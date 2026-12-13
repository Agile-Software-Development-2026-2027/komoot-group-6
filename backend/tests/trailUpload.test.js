import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import app from '../src/app.js';
import { supabase, supabaseAsUser } from '../src/config/supabase.js';

vi.mock('../src/config/supabase.js', () => ({
  supabase: { auth: { getUser: vi.fn() } },
  supabaseAsUser: vi.fn(),
}));

const UPLOAD_ID = 'a7000000-0000-4000-a000-000000000043';
const USER_ID = 'a8000000-0000-4000-a000-000000000043';
const PUBLIC_ID = 'a9000000-0000-4000-a000-000000000043';
const COVER = Buffer.from('/9j/4AD/2Q==', 'base64');
const GPX = `<gpx><trk><trkseg>
  <trkpt lat="39.30" lon="16.20"><ele>100</ele></trkpt>
  <trkpt lat="39.31" lon="16.20"><ele>150</ele></trkpt>
</trkseg><trkseg>
  <trkpt lat="39.40" lon="16.20"><ele>250</ele></trkpt>
  <trkpt lat="39.41" lon="16.20"><ele>240</ele></trkpt>
</trkseg></trk></gpx>`;

const METADATA = {
  uploadId: UPLOAD_ID,
  name: '  Lake trail  ',
  description: 'A walk around the lake.',
  difficulty: 'E',
  trailType: 'hiking',
  isPublic: 'false',
};

const upsert = vi.fn();
const findUpload = vi.fn();
const savedUpload = vi.fn();
const update = vi.fn();
const listUploads = vi.fn();
const filterUploads = vi.fn();
const upsertTrailTags = vi.fn();
const rpc = vi.fn();
const checkpointsInsert = vi.fn();
const checkpointsExisting = vi.fn();
let coversDir;

function coverPath() {
  const reference = upsert.mock.calls[0][0].image_url;
  return join(coversDir, reference.split('/').at(-1));
}

function upload(fields = {}, gpx = GPX, cover = COVER) {
  const req = request(app).post('/api/trails').set('Authorization', 'Bearer trail-token');
  for (const [key, value] of Object.entries({ ...METADATA, ...fields })) req.field(key, value);
  req.attach('file', Buffer.from(gpx), 'lake.gpx');
  if (cover) req.attach('cover', cover, { filename: 'cover.jpg', contentType: 'image/jpeg' });
  return req;
}

beforeEach(async () => {
  vi.resetAllMocks();
  coversDir = await mkdtemp(join(tmpdir(), 'qomoot-trail-upload-'));
  vi.stubEnv('TRAIL_COVERS_DIR', coversDir);
  supabase.auth.getUser.mockResolvedValue({ data: { user: { id: USER_ID } }, error: null });
  filterUploads.mockReturnThis();
  const lookup = { eq: filterUploads, maybeSingle: findUpload, order: listUploads };
  const checkpointsLookup = { eq: vi.fn().mockReturnThis(), limit: checkpointsExisting };
  supabaseAsUser.mockReturnValue({
    from: (table) => {
      if (table === 'checkpoints') return { select: () => checkpointsLookup, insert: checkpointsInsert };
      if (table === 'trail_tags') return { upsert: upsertTrailTags };
      return { upsert, update, select: () => lookup };
    },
    rpc,
  });
  upsert.mockReturnValue({ select: () => ({ maybeSingle: savedUpload }) });
  findUpload.mockResolvedValue({ data: null, error: null });
  savedUpload.mockResolvedValue({ data: { id: UPLOAD_ID }, error: null });
  upsertTrailTags.mockResolvedValue({ error: null });
  checkpointsExisting.mockResolvedValue({ data: [], error: null });
  checkpointsInsert.mockReturnValue({
    select: vi.fn().mockResolvedValue({ data: [], error: null }),
  });
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(coversDir, { recursive: true, force: true });
});

it('saves the private JPEG locally and stores its trail with the authenticated owner', async () => {
  const res = await upload();
  expect(res.status).toBe(201);
  expect(res.body.geometry).toEqual({ type: 'Point', coordinates: [16.20, 39.30] });
  expect(await readFile(coverPath())).toEqual(COVER);
  expect(upsert).toHaveBeenCalledWith(expect.objectContaining({
    id: UPLOAD_ID,
    created_by: USER_ID,
    source: 'gpx',
    is_public: false,
    name: 'Lake trail',
    length_m: 2224,
    ascent_m: 50,
    descent_m: 10,
    route_geojson: {
      type: 'MultiLineString',
      coordinates: [
        [[16.20, 39.30, 100], [16.20, 39.31, 150]],
        [[16.20, 39.40, 250], [16.20, 39.41, 240]],
      ],
    },
  }), { onConflict: 'id', ignoreDuplicates: true });
  expect(res.body.properties.imageUrl).toBeUndefined();
  expect(upsertTrailTags).not.toHaveBeenCalled();
  expect(upsert.mock.calls[0][0].image_url).toMatch(/^trail-covers\/gpx-.*\.jpg$/);
});

it('keeps the same photo and path when a public trail becomes private', async () => {
  expect((await upload({ isPublic: 'true' })).status).toBe(201);
  expect(await readFile(coverPath())).toEqual(COVER);

  const query = {
    eq: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue({ data: { id: UPLOAD_ID, is_public: false }, error: null }),
  };
  update.mockReturnValue(query);
  const res = await request(app).patch(`/api/trails/${UPLOAD_ID}/visibility`)
    .set('Authorization', 'Bearer trail-token').send({ isPublic: false });

  expect(res.status).toBe(200);
  expect(update).toHaveBeenCalledWith({ is_public: false });
  expect(await readFile(coverPath())).toEqual(COVER);
  expect(await readdir(coversDir)).toHaveLength(1);
});

it('validates the GPX, photo and required fields before writing anything', async () => {
  expect((await upload({}, '<gpx>')).status).toBe(400);
  expect((await upload({}, GPX, null)).status).toBe(400);
  expect((await upload({ difficulty: '' })).status).toBe(400);
  expect(await readdir(coversDir)).toEqual([]);
  expect(upsert).not.toHaveBeenCalled();
});

it('reports an overlap with the existing trail name and removes the staging photo', async () => {
  findUpload
    .mockResolvedValueOnce({ data: null, error: null })
    .mockResolvedValueOnce({ data: { name: 'Existing Lake Loop' }, error: null });
  savedUpload.mockResolvedValue({ data: null, error: {
    code: '23505', message: 'A similar public trail already exists.', details: PUBLIC_ID,
  } });
  const res = await upload();
  expect(res.status).toBe(409);
  expect(res.body.existingTrailId).toBe(PUBLIC_ID);
  expect(res.body.existingTrailName).toBe('Existing Lake Loop');
  expect(await readdir(coversDir)).toEqual([]);
});

it('returns the saved trail on retry without writing another photo', async () => {
  findUpload.mockResolvedValue({ data: { id: UPLOAD_ID, is_public: false }, error: null });
  rpc.mockResolvedValue({ data: [{ id: UPLOAD_ID, name: 'Saved trail', lng: 16.2, lat: 39.3 }], error: null });
  const res = await upload();
  expect(res.status).toBe(200);
  expect(res.body.properties.name).toBe('Saved trail');
  expect(await readdir(coversDir)).toEqual([]);
  expect(upsert).not.toHaveBeenCalled();
});

it('keeps the cover and adds tags to the saved trail after a gateway timeout', async () => {
  const fields = { tags: JSON.stringify(['Sila']) };
  savedUpload.mockResolvedValueOnce({ data: null, status: 504, error: { message: 'upstream request timeout' } });
  const timedOut = await upload(fields);
  expect(timedOut.status).toBe(504);
  expect(timedOut.body.error).toContain('Try again');
  expect(await readFile(coverPath() + '.pending')).toEqual(COVER);

  const image_url = upsert.mock.calls[0][0].image_url;
  findUpload.mockResolvedValueOnce({ data: { id: UPLOAD_ID, image_url }, error: null });
  rpc.mockResolvedValueOnce({ data: [{ id: UPLOAD_ID, name: 'Saved before timeout', lng: 16.2, lat: 39.3 }], error: null });
  expect((await upload(fields)).body.properties.name).toBe('Saved before timeout');
  expect(upsert).toHaveBeenCalledTimes(1);
  expect(upsertTrailTags).toHaveBeenCalledExactlyOnceWith(
    { trail_id: UPLOAD_ID, tags: ['Sila'] },
    { onConflict: 'trail_id', ignoreDuplicates: true },
  );
  expect(await readFile(coverPath())).toEqual(COVER);
  expect(await readdir(coversDir)).toHaveLength(1);
});

it('discards the staging photo if PostgreSQL canceled the insert', async () => {
  savedUpload.mockResolvedValueOnce({ data: null, error: {
    code: '57014', message: 'canceling statement due to statement timeout',
  } });
  expect((await upload()).status).toBe(504);
  expect(await readdir(coversDir)).toEqual([]);
});

it('removes only the staging photo when another request has already saved the same id', async () => {
  findUpload.mockResolvedValueOnce({ data: null, error: null })
    .mockResolvedValueOnce({ data: { id: UPLOAD_ID, is_public: false }, error: null });
  savedUpload.mockResolvedValue({ data: null, error: null });
  rpc.mockResolvedValue({ data: [{ id: UPLOAD_ID, name: 'Saved by the other request', lng: 16.2, lat: 39.3 }], error: null });

  const res = await upload();
  expect(res.status).toBe(200);
  expect(res.body.properties.name).toBe('Saved by the other request');
  expect(await readdir(coversDir)).toEqual([]);
});

it('reports a missing visibility migration before writing a local photo', async () => {
  findUpload.mockResolvedValue({ data: null, error: { code: '42703' } });
  expect((await upload()).status).toBe(503);
  expect(await readdir(coversDir)).toEqual([]);
});

it('saves private tags and validated waypoints along with the uploaded GPX trail', async () => {
  const waypoints = [
    { name: 'Belvedere', description: 'Vista sul lago', kind: 'viewpoint', lng: 16.205, lat: 39.305 },
    { name: 'Chiosco', description: '', kind: 'bar', lng: 16.208, lat: 39.309 },
  ];
  checkpointsInsert.mockReturnValue({
    select: vi.fn().mockResolvedValue({
      data: [
        { id: 'cp-1', name: 'Belvedere', description: 'Vista sul lago', kind: 'viewpoint', position: 0, elevation_m: null },
        { id: 'cp-2', name: 'Chiosco', description: null, kind: 'bar', position: 1, elevation_m: null },
      ],
      error: null,
    }),
  });

  const res = await upload({
    waypoints: JSON.stringify(waypoints),
    tags: JSON.stringify([' Sila ', 'sila', 'Weekend']),
  });
  expect(res.status).toBe(201);
  expect(upsertTrailTags).toHaveBeenCalledWith(
    { trail_id: UPLOAD_ID, tags: ['Sila', 'Weekend'] },
    { onConflict: 'trail_id', ignoreDuplicates: true },
  );
  expect(res.body.properties.tags).toBeUndefined();
  expect(checkpointsInsert).toHaveBeenCalledWith([
    {
      trail_id: UPLOAD_ID,
      name: 'Belvedere',
      description: 'Vista sul lago',
      kind: 'viewpoint',
      position: 0,
      location: 'SRID=4326;POINT(16.205 39.305)',
      elevation_m: null,
    },
    {
      trail_id: UPLOAD_ID,
      name: 'Chiosco',
      description: null,
      kind: 'bar',
      position: 1,
      location: 'SRID=4326;POINT(16.208 39.309)',
      elevation_m: null,
    },
  ]);
  expect(res.body.properties.waypoints).toEqual([
    { id: 'cp-1', name: 'Belvedere', description: 'Vista sul lago', kind: 'viewpoint', position: 0, elevationM: null, lng: 16.205, lat: 39.305 },
    { id: 'cp-2', name: 'Chiosco', description: null, kind: 'bar', position: 1, elevationM: null, lng: 16.208, lat: 39.309 },
  ]);
});

it('rejects invalid tags before writing either the trail or its cover', async () => {
  const res = await upload({ tags: JSON.stringify(['x'.repeat(31)]) });
  expect(res.status).toBe(400);
  expect(upsert).not.toHaveBeenCalled();
  expect(upsertTrailTags).not.toHaveBeenCalled();
  expect(await readdir(coversDir)).toEqual([]);
});

it('asks for the tags migration before writing a tagged trail', async () => {
  findUpload.mockResolvedValue({ data: null, error: { code: 'PGRST200' } });
  const res = await upload({ tags: JSON.stringify(['Sila']) });
  expect(res.status).toBe(503);
  expect(upsert).not.toHaveBeenCalled();
  expect(await readdir(coversDir)).toEqual([]);
});

it('lists the tags of uploaded trails on the private profile, including old uploads', async () => {
  listUploads.mockResolvedValue({ data: [
    { id: UPLOAD_ID, trail_tags: { tags: ['Weekend'] } },
    { id: PUBLIC_ID, trail_tags: null },
  ], error: null });

  const res = await request(app).get('/api/profile/uploaded-trails')
    .set('Authorization', 'Bearer trail-token');

  expect(res.status).toBe(200);
  expect(res.headers['cache-control']).toBe('no-store');
  expect(res.body).toEqual([
    { id: UPLOAD_ID, tags: ['Weekend'] },
    { id: PUBLIC_ID, tags: [] },
  ]);
  expect(filterUploads).toHaveBeenCalledWith('created_by', USER_ID);
});

it('still lists uploaded trails while the tag migration is pending', async () => {
  listUploads.mockResolvedValueOnce({ data: null, error: { code: 'PGRST200' } })
    .mockResolvedValueOnce({ data: [{ id: UPLOAD_ID }], error: null });

  const res = await request(app).get('/api/profile/uploaded-trails')
    .set('Authorization', 'Bearer trail-token');

  expect(res.status).toBe(200);
  expect(res.body).toEqual([{ id: UPLOAD_ID }]);
});

it('sets and clears tags only on a trail uploaded by the current user', async () => {
  const edit = (id, tags) => request(app).put(`/api/trails/${id}/tags`)
    .set('Authorization', 'Bearer trail-token').send({ tags });
  findUpload.mockResolvedValueOnce({ data: { id: UPLOAD_ID }, error: null })
    .mockResolvedValueOnce({ data: { id: UPLOAD_ID }, error: null });

  expect((await edit(UPLOAD_ID, ['Acqua', 'Weekend'])).body).toEqual({ tags: ['Acqua', 'Weekend'] });
  expect((await edit(UPLOAD_ID, [])).body).toEqual({ tags: [] });
  expect((await edit(PUBLIC_ID, ['Other user'])).status).toBe(404);
  expect(filterUploads).toHaveBeenCalledWith('created_by', USER_ID);
  expect(filterUploads).toHaveBeenCalledWith('source', 'gpx');
  expect(upsertTrailTags.mock.calls).toEqual([
    [{ trail_id: UPLOAD_ID, tags: ['Acqua', 'Weekend'] }, { onConflict: 'trail_id' }],
    [{ trail_id: UPLOAD_ID, tags: [] }, { onConflict: 'trail_id' }],
  ]);
});

it('rejects invalid waypoints before staging a photo or inserting the trail', async () => {
  const tooMany = Array.from({ length: 6 }, (_, i) => ({
    name: `Point ${i + 1}`, kind: 'water', lng: 16.2, lat: 39.3,
  }));
  const res = await upload({ waypoints: JSON.stringify(tooMany) });
  expect(res.status).toBe(400);
  expect(res.body.error).toContain('5 waypoints');
  expect(upsert).not.toHaveBeenCalled();
  expect(checkpointsInsert).not.toHaveBeenCalled();
  expect(await readdir(coversDir)).toEqual([]);
});

it('does not duplicate waypoints on an idempotent retry when checkpoints already exist', async () => {
  findUpload.mockResolvedValue({ data: { id: UPLOAD_ID, is_public: false }, error: null });
  checkpointsExisting.mockResolvedValue({ data: [{ id: 'cp-1' }], error: null });
  rpc.mockResolvedValueOnce({ data: [{ id: UPLOAD_ID, name: 'Saved trail', lng: 16.2, lat: 39.3 }], error: null })
    .mockResolvedValueOnce({ data: [{ id: 'cp-1', name: 'Fonte', description: null, kind: 'water', position: 0, elevation_m: null, lng: 16.2, lat: 39.3 }], error: null });

  const res = await upload({
    waypoints: JSON.stringify([{ name: 'Fonte', kind: 'water', lng: 16.2, lat: 39.3 }]),
  });
  expect(res.status).toBe(200);
  expect(checkpointsInsert).not.toHaveBeenCalled();
  expect(res.body.properties.waypoints).toHaveLength(1);
});
