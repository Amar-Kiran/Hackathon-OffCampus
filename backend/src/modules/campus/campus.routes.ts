import { Router } from 'express';
import { z } from 'zod';
import { getDataMode, prisma } from '../../config/prisma';
import { demoStore } from '../../data/demoStore';
import { requireRoles } from '../../middleware/auth';
import { asyncHandler } from '../../middleware/errorHandler';
import { validateBody } from '../../middleware/validate';
import { sendSuccess } from '../../utils/apiResponse';
import { AppError, NotFoundError } from '../../utils/errors';
import { CAMPUS_BOUNDARY_POLYGON, CAMPUS_BOUNDS, isPointInsideCampus } from '../../data/campusVerifiedData';

const router = Router();

const locationSchema = z.object({
  name: z.string().min(2).max(160),
  category: z.string().min(2).max(60),
  building: z.string().min(2).max(120),
  floor: z.string().max(60).optional().nullable(),
  description: z.string().min(4).max(600),
  landmarks: z.string().max(250).optional().nullable(),
  facilities: z.array(z.string()).default([]),
  latitude: z.coerce.number(),
  longitude: z.coerce.number(),
  entranceLat: z.coerce.number().optional().nullable(),
  entranceLng: z.coerce.number().optional().nullable(),
  isVerified: z.boolean().optional().default(true),
  routeHint: z.string().max(400).optional().nullable(),
});

const pathwaySchema = z.object({
  name: z.string().min(2).max(160),
  points: z.array(z.tuple([z.coerce.number(), z.coerce.number()])).min(2),
  isVerified: z.boolean().optional().default(true),
});

const directorySchema = z.object({
  name: z.string().min(2).max(160),
  category: z.enum(['Administrative', 'Academic', 'Facility']),
  building: z.string().min(2).max(120),
  floor: z.string().max(60).optional(),
  roomNumber: z.string().max(40).optional(),
  latitude: z.coerce.number().optional().nullable(),
  longitude: z.coerce.number().optional().nullable(),
  phone: z.string().max(40).optional(),
  email: z.string().max(120).optional(),
  workingHours: z.string().min(2).max(160),
  inCharge: z.string().min(2).max(120),
  description: z.string().min(4).max(600),
});

const serviceSchema = z.object({
  name: z.string().min(2).max(160),
  category: z.string().min(2).max(60),
  location: z.string().min(2).max(200),
  contactName: z.string().max(120).optional(),
  phone: z.string().max(40).optional(),
  email: z.string().max(120).optional(),
  workingHours: z.string().min(2).max(200),
  facilities: z.array(z.string()).default([]),
  description: z.string().min(4).max(600),
});

const lostFoundSchema = z.object({
  type: z.enum(['LOST', 'FOUND']),
  title: z.string().min(3).max(160),
  description: z.string().min(5).max(800),
  category: z.string().min(2).max(60),
  location: z.string().min(2).max(160),
  itemDate: z.string().min(1),
  imageUrl: z.string().max(500).optional().nullable(),
  contactName: z.string().min(2).max(120),
  contactPhone: z.string().max(40).optional(),
  contactEmail: z.string().max(120).optional(),
  reportedById: z.string().optional(),
});

const emergencySchema = z.object({
  title: z.string().min(2).max(160),
  category: z.string().min(2).max(60),
  phone: z.string().min(3).max(40),
  altPhone: z.string().max(40).optional(),
  location: z.string().max(160).optional(),
  available: z.string().max(80).default('24/7'),
  priority: z.coerce.number().int().min(1).max(10).default(1),
  description: z.string().max(400).optional(),
});

// Campus Boundary & Pathways
router.get(
  '/boundary',
  asyncHandler(async (_req, res) => {
    return sendSuccess(res, {
      bounds: CAMPUS_BOUNDS,
      polygon: CAMPUS_BOUNDARY_POLYGON,
    });
  })
);

router.get(
  '/pathways',
  asyncHandler(async (_req, res) => {
    if (getDataMode() === 'demo-fallback') return sendSuccess(res, demoStore.campusPathways);
    return sendSuccess(res, await (prisma as any).campusPathway.findMany({ orderBy: { name: 'asc' } }));
  })
);

router.post(
  '/pathways',
  requireRoles('ADMIN'),
  validateBody(pathwaySchema),
  asyncHandler(async (req, res) => {
    const outOfBounds = req.body.points.some(([lat, lng]: [number, number]) => !isPointInsideCampus(lat, lng));
    if (outOfBounds) {
      throw new AppError('All pathway points must lie inside the official IIIT RGUKT RK Valley campus boundary.', 400);
    }
    if (getDataMode() === 'demo-fallback') {
      const pw = { id: demoStore.makeId('path'), ...req.body };
      demoStore.campusPathways.push(pw);
      return sendSuccess(res, pw, { statusCode: 201, message: 'Pedestrian pathway added.' });
    }
    const pw = await (prisma as any).campusPathway.create({ data: req.body });
    return sendSuccess(res, pw, { statusCode: 201, message: 'Pedestrian pathway added.' });
  })
);

router.put(
  '/pathways/:id',
  requireRoles('ADMIN'),
  validateBody(pathwaySchema.partial()),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (req.body.points) {
      const outOfBounds = req.body.points.some(([lat, lng]: [number, number]) => !isPointInsideCampus(lat, lng));
      if (outOfBounds) {
        throw new AppError('All pathway points must lie inside the official IIIT RGUKT RK Valley campus boundary.', 400);
      }
    }
    if (getDataMode() === 'demo-fallback') {
      const pw = demoStore.campusPathways.find((p) => p.id === id);
      if (!pw) throw new NotFoundError('Pathway not found.');
      Object.assign(pw, req.body);
      return sendSuccess(res, pw, { message: 'Pedestrian pathway updated.' });
    }
    const pw = await (prisma as any).campusPathway.update({ where: { id }, data: req.body });
    return sendSuccess(res, pw, { message: 'Pedestrian pathway updated.' });
  })
);

router.delete(
  '/pathways/:id',
  requireRoles('ADMIN'),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (getDataMode() === 'demo-fallback') {
      demoStore.campusPathways = demoStore.campusPathways.filter((p) => p.id !== id);
      return sendSuccess(res, { id }, { message: 'Pathway deleted.' });
    }
    await (prisma as any).campusPathway.delete({ where: { id } });
    return sendSuccess(res, { id }, { message: 'Pathway deleted.' });
  })
);

// Buildings & Locations
router.get(
  '/buildings',
  asyncHandler(async (_req, res) => {
    if (getDataMode() === 'demo-fallback') return sendSuccess(res, demoStore.campusBuildings);
    return sendSuccess(res, await prisma.campusBuilding.findMany({ orderBy: { name: 'asc' } }));
  })
);

router.get(
  '/locations',
  asyncHandler(async (req, res) => {
    const search = String(req.query.search || '').trim().toLowerCase();
    const category = String(req.query.category || '').trim();
    if (getDataMode() === 'demo-fallback') {
      let items = [...demoStore.campusLocations];
      if (category) items = items.filter((l) => l.category.toLowerCase() === category.toLowerCase());
      if (search) {
        items = items.filter(
          (l) =>
            l.name.toLowerCase().includes(search) ||
            l.building.toLowerCase().includes(search) ||
            l.category.toLowerCase().includes(search) ||
            l.description.toLowerCase().includes(search)
        );
      }
      return sendSuccess(res, items);
    }
    const items = await prisma.campusLocation.findMany({
      where: {
        ...(category ? { category: { equals: category, mode: 'insensitive' } } : {}),
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: 'insensitive' } },
                { building: { contains: search, mode: 'insensitive' } },
                { description: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: { name: 'asc' },
    });
    return sendSuccess(res, items);
  })
);

router.post(
  '/locations',
  requireRoles('ADMIN'),
  validateBody(locationSchema),
  asyncHandler(async (req, res) => {
    if (!isPointInsideCampus(req.body.latitude, req.body.longitude)) {
      throw new AppError('Location coordinates must be inside the official IIIT RGUKT RK Valley campus boundary.', 400);
    }
    if (getDataMode() === 'demo-fallback') {
      const loc = { id: demoStore.makeId('loc'), buildingId: null, ...req.body };
      demoStore.campusLocations.push(loc);
      return sendSuccess(res, loc, { statusCode: 201, message: 'Campus location added.' });
    }
    const loc = await prisma.campusLocation.create({ data: req.body });
    return sendSuccess(res, loc, { statusCode: 201, message: 'Campus location added.' });
  })
);

router.put(
  '/locations/:id',
  requireRoles('ADMIN'),
  validateBody(locationSchema.partial()),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (req.body.latitude !== undefined && req.body.longitude !== undefined) {
      if (!isPointInsideCampus(req.body.latitude, req.body.longitude)) {
        throw new AppError('Updated coordinates must lie inside the official IIIT RGUKT RK Valley campus boundary.', 400);
      }
    }
    if (getDataMode() === 'demo-fallback') {
      const loc = demoStore.campusLocations.find((l) => l.id === id);
      if (!loc) throw new NotFoundError('Campus location not found.');
      Object.assign(loc, req.body);
      return sendSuccess(res, loc, { message: 'Campus location updated.' });
    }
    const loc = await prisma.campusLocation.update({ where: { id }, data: req.body });
    return sendSuccess(res, loc, { message: 'Campus location updated.' });
  })
);

router.patch(
  '/locations/:id/verify',
  requireRoles('ADMIN'),
  validateBody(z.object({ isVerified: z.boolean() })),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (getDataMode() === 'demo-fallback') {
      const loc = demoStore.campusLocations.find((l) => l.id === id);
      if (!loc) throw new NotFoundError('Campus location not found.');
      loc.isVerified = req.body.isVerified;
      return sendSuccess(res, loc, { message: req.body.isVerified ? 'Location verified & approved.' : 'Location marked unverified.' });
    }
    const loc = await (prisma.campusLocation as any).update({ where: { id }, data: { isVerified: req.body.isVerified } });
    return sendSuccess(res, loc, { message: req.body.isVerified ? 'Location verified & approved.' : 'Location marked unverified.' });
  })
);

router.delete(
  '/locations/:id',
  requireRoles('ADMIN'),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (getDataMode() === 'demo-fallback') {
      demoStore.campusLocations = demoStore.campusLocations.filter((l) => l.id !== id);
      return sendSuccess(res, { id }, { message: 'Location deleted.' });
    }
    await prisma.campusLocation.delete({ where: { id } });
    return sendSuccess(res, { id }, { message: 'Location deleted.' });
  })
);

// Services
router.get(
  '/services',
  asyncHandler(async (_req, res) => {
    if (getDataMode() === 'demo-fallback') return sendSuccess(res, demoStore.campusServices);
    return sendSuccess(res, await prisma.campusService.findMany({ orderBy: { name: 'asc' } }));
  })
);

router.post(
  '/services',
  requireRoles('ADMIN'),
  validateBody(serviceSchema),
  asyncHandler(async (req, res) => {
    if (getDataMode() === 'demo-fallback') {
      const srv = { id: demoStore.makeId('srv'), ...req.body };
      demoStore.campusServices.push(srv);
      return sendSuccess(res, srv, { statusCode: 201, message: 'Campus service added.' });
    }
    return sendSuccess(res, await prisma.campusService.create({ data: req.body }), { statusCode: 201, message: 'Campus service added.' });
  })
);

router.delete(
  '/services/:id',
  requireRoles('ADMIN'),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (getDataMode() === 'demo-fallback') {
      demoStore.campusServices = demoStore.campusServices.filter((s) => s.id !== id);
      return sendSuccess(res, { id }, { message: 'Service deleted.' });
    }
    await prisma.campusService.delete({ where: { id } });
    return sendSuccess(res, { id }, { message: 'Service deleted.' });
  })
);

// Directory
router.get(
  '/directory',
  asyncHandler(async (req, res) => {
    const search = String(req.query.search || '').trim().toLowerCase();
    const category = String(req.query.category || '').trim();
    if (getDataMode() === 'demo-fallback') {
      let items = [...demoStore.directory];
      if (category) items = items.filter((d) => d.category.toLowerCase() === category.toLowerCase());
      if (search) {
        items = items.filter(
          (d) =>
            d.name.toLowerCase().includes(search) ||
            d.building.toLowerCase().includes(search) ||
            d.inCharge.toLowerCase().includes(search) ||
            d.description.toLowerCase().includes(search)
        );
      }
      return sendSuccess(res, items);
    }
    const items = await prisma.departmentDirectory.findMany({
      where: {
        ...(category ? { category: { equals: category, mode: 'insensitive' } } : {}),
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: 'insensitive' } },
                { building: { contains: search, mode: 'insensitive' } },
                { inCharge: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });
    return sendSuccess(res, items);
  })
);

router.post(
  '/directory',
  requireRoles('ADMIN'),
  validateBody(directorySchema),
  asyncHandler(async (req, res) => {
    if (getDataMode() === 'demo-fallback') {
      const entry = { id: demoStore.makeId('dir'), ...req.body };
      demoStore.directory.push(entry);
      return sendSuccess(res, entry, { statusCode: 201, message: 'Directory entry added.' });
    }
    return sendSuccess(res, await prisma.departmentDirectory.create({ data: req.body }), { statusCode: 201, message: 'Directory entry added.' });
  })
);

router.delete(
  '/directory/:id',
  requireRoles('ADMIN'),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (getDataMode() === 'demo-fallback') {
      demoStore.directory = demoStore.directory.filter((d) => d.id !== id);
      return sendSuccess(res, { id }, { message: 'Directory entry deleted.' });
    }
    await prisma.departmentDirectory.delete({ where: { id } });
    return sendSuccess(res, { id }, { message: 'Directory entry deleted.' });
  })
);

// Lost & Found
router.get(
  '/lost-found',
  asyncHandler(async (req, res) => {
    const type = String(req.query.type || '').trim().toUpperCase();
    if (getDataMode() === 'demo-fallback') {
      let items = [...demoStore.lostFound];
      if (type) items = items.filter((i) => i.type === type);
      return sendSuccess(res, items.sort((a, b) => new Date(b.itemDate).getTime() - new Date(a.itemDate).getTime()));
    }
    const items = await prisma.lostFoundItem.findMany({
      where: { ...(type === 'LOST' || type === 'FOUND' ? { type } : {}) },
      orderBy: { itemDate: 'desc' },
    });
    return sendSuccess(res, items);
  })
);

router.post(
  '/lost-found',
  validateBody(lostFoundSchema),
  asyncHandler(async (req, res) => {
    if (getDataMode() === 'demo-fallback') {
      const item = { id: demoStore.makeId('lf'), ...req.body, status: 'OPEN' as const };
      demoStore.lostFound.unshift(item);
      return sendSuccess(res, item, { statusCode: 201, message: `${req.body.type === 'LOST' ? 'Lost' : 'Found'} item report submitted.` });
    }
    const item = await prisma.lostFoundItem.create({
      data: {
        ...req.body,
        reportedById: req.user?.id || req.body.reportedById || null,
        itemDate: new Date(req.body.itemDate),
        status: 'OPEN',
      },
    });
    return sendSuccess(res, item, { statusCode: 201, message: 'Report submitted.' });
  })
);

router.patch(
  '/lost-found/:id',
  requireRoles('ADMIN', 'WARDEN'),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const status = String(req.body.status || 'RESOLVED').toUpperCase();
    if (getDataMode() === 'demo-fallback') {
      const item = demoStore.lostFound.find((i) => i.id === id);
      if (!item) throw new NotFoundError('Item not found.');
      item.status = status;
      return sendSuccess(res, item, { message: 'Item status updated.' });
    }
    return sendSuccess(
      res,
      await prisma.lostFoundItem.update({ where: { id }, data: { status: status as any } }),
      { message: 'Item status updated.' }
    );
  })
);

// Emergency contacts
router.get(
  '/emergency-contacts',
  asyncHandler(async (_req, res) => {
    if (getDataMode() === 'demo-fallback') {
      return sendSuccess(res, [...demoStore.emergencyContacts].sort((a, b) => a.priority - b.priority));
    }
    return sendSuccess(res, await prisma.emergencyContact.findMany({ orderBy: { priority: 'asc' } }));
  })
);

router.post(
  '/emergency-contacts',
  requireRoles('ADMIN'),
  validateBody(emergencySchema),
  asyncHandler(async (req, res) => {
    if (getDataMode() === 'demo-fallback') {
      const em = { id: demoStore.makeId('emg'), ...req.body };
      demoStore.emergencyContacts.push(em);
      return sendSuccess(res, em, { statusCode: 201, message: 'Emergency contact added.' });
    }
    return sendSuccess(res, await prisma.emergencyContact.create({ data: req.body }), { statusCode: 201, message: 'Emergency contact added.' });
  })
);

router.delete(
  '/lost-found/:id',
  requireRoles('ADMIN'),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (getDataMode() === 'demo-fallback') {
      demoStore.lostFound = demoStore.lostFound.filter((i) => i.id !== id);
      return sendSuccess(res, { id }, { message: 'Lost & Found item removed.' });
    }
    await prisma.lostFoundItem.delete({ where: { id } });
    return sendSuccess(res, { id }, { message: 'Lost & Found item removed.' });
  })
);

router.delete(
  '/emergency-contacts/:id',
  requireRoles('ADMIN'),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (getDataMode() === 'demo-fallback') {
      demoStore.emergencyContacts = demoStore.emergencyContacts.filter((e) => e.id !== id);
      return sendSuccess(res, { id }, { message: 'Emergency contact removed.' });
    }
    await prisma.emergencyContact.delete({ where: { id } });
    return sendSuccess(res, { id }, { message: 'Emergency contact removed.' });
  })
);

export default router;
