import { DOMParser } from '@xmldom/xmldom';
import { gpx } from '@tmcw/togeojson';

// Error thrown when a GPX file cannot be converted.
// "code" tells the controller which HTTP status to answer with.
export class GpxParseError extends Error {
  constructor(message, code) {
    super(message);
    this.name = 'GpxParseError';
    this.code = code; // 'INVALID_XML' | 'NOT_GPX' | 'NO_TRACK' | 'INVALID_COORDINATES'
  }
}

// Geometry types that describe a path (tracks and routes).
// Single points (waypoints, e.g. a hut or a spring) are left out.
const LINE_TYPES = ['LineString', 'MultiLineString'];

// Reads the XML text into a DOM document.
// Any XML error (not only fatal ones) makes the file invalid.
function readXml(text) {
  const parser = new DOMParser({
    onError: (level, message) => {
      if (level !== 'warning') {
        throw new GpxParseError(`The file is not valid XML: ${message}`, 'INVALID_XML');
      }
    },
  });

  try {
    return parser.parseFromString(text, 'text/xml');
  } catch {
    // xmldom wraps the error thrown above: we throw a clean one
    throw new GpxParseError('The file is not valid XML', 'INVALID_XML');
  }
}

// The lines of a geometry, always as a list of lines:
// a LineString is one line, a MultiLineString is already a list of lines
function linesOf(geometry) {
  return geometry.type === 'LineString' ? [geometry.coordinates] : geometry.coordinates;
}

// True if every point of the geometry has a third value (the elevation)
function hasElevation(geometry) {
  return linesOf(geometry).every((line) => line.every((point) => point.length >= 3));
}

// True if every point is a real place on Earth:
// longitude between -180 and 180, latitude between -90 and 90
function hasValidCoordinates(geometry) {
  return linesOf(geometry).every((line) =>
    line.every(([lon, lat]) => Math.abs(lon) <= 180 && Math.abs(lat) <= 90)
  );
}

// Reads the trimmed <time> text of a GPX point (<trkpt> or <rtept>), or null if missing.
function readPointTime(pointNode) {
  const timeEl = pointNode.getElementsByTagName('time')[0];
  const value = timeEl?.textContent?.trim();
  return value || null;
}

// Extracts one time (or null) per valid point in a segment/route, keeping 1:1 alignment.
// Returns null if fewer than 2 valid points (same rule as @tmcw/togeojson).
function extractSegmentTimes(containerNode, pointTag) {
  const pts = Array.from(containerNode.getElementsByTagName(pointTag));
  const times = [];
  for (const pt of pts) {
    const lon = Number.parseFloat(pt.getAttribute('lon'));
    const lat = Number.parseFloat(pt.getAttribute('lat'));
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) continue;
    times.push(readPointTime(pt));
  }
  return times.length >= 2 ? times : null;
}

// Extracts aligned times for every valid <trk> and <rte> in the exact order of gpx(doc).
function extractAlignedTimes(doc) {
  const result = [];

  for (const trk of Array.from(doc.getElementsByTagName('trk'))) {
    const segTimes = [];
    for (const seg of Array.from(trk.getElementsByTagName('trkseg'))) {
      const times = extractSegmentTimes(seg, 'trkpt');
      if (times) segTimes.push(times);
    }
    if (segTimes.length > 0) {
      result.push(segTimes.length === 1 ? segTimes[0] : segTimes);
    }
  }

  for (const rte of Array.from(doc.getElementsByTagName('rte'))) {
    const times = extractSegmentTimes(rte, 'rtept');
    if (times) result.push(times);
  }

  return result;
}

// True if at least one point has a parseable timestamp.
function hasValidTime(alignedTimes) {
  if (!alignedTimes) return false;
  const flat = Array.isArray(alignedTimes[0]) ? alignedTimes.flat() : alignedTimes;
  return flat.some((t) => typeof t === 'string' && Number.isFinite(Date.parse(t)));
}

// Converts the text of a .gpx file into a GeoJSON FeatureCollection.
// Coordinates are [longitude, latitude, elevation].
export function parseGpx(text) {
  if (typeof text !== 'string' || !text.trim()) {
    throw new GpxParseError('The file is empty', 'INVALID_XML');
  }

  // Some apps save files with an invisible "BOM" character at the start:
  // the XML parser rejects it, so we remove it
  const doc = readXml(text.replace(/^\uFEFF/, ''));
  
  // A valid XML file is not necessarily a GPX file
  if (doc.documentElement?.localName !== 'gpx') {
    throw new GpxParseError('The file is not a GPX file', 'NOT_GPX');
  }
  const alignedTimesList = extractAlignedTimes(doc);

  const features = gpx(doc).features
                  .filter((feature) => LINE_TYPES.includes(feature.geometry?.type))
                  .map((feature, index) => {
                    const alignedTimes = alignedTimesList[index];
                    const hasTime = hasValidTime(alignedTimes);
                    const properties = {
                      ...feature.properties,
                      hasElevation: hasElevation(feature.geometry),
                      hasTime,
                    };
                    if (hasTime) {
                      properties.coordinateProperties = {
                        ...feature.properties?.coordinateProperties,
                        times: alignedTimes,
                      };
                    }
                    return {...feature, properties };
                  });

  
  if (features.length === 0) {
    throw new GpxParseError('The GPX file contains no track or route', 'NO_TRACK');
  }

   if (!features.every((feature) => hasValidCoordinates(feature.geometry))) {
    throw new GpxParseError('The GPX file contains invalid coordinates', 'INVALID_COORDINATES');
  }

  return { type: 'FeatureCollection', features };
}