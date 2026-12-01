import { Request, Response } from 'express';
import { GstHeadCategory } from '@prisma/client';
import { asyncHandler } from '../../utils/asyncHandler';
import { sendSuccess } from '../../utils/apiResponse';
import * as svc from './gstSettings.service';

export const listGstRegistrationsHandler = asyncHandler(async (req: Request, res: Response) => {
  const registrations = await svc.listGstRegistrations(req.query.activeOnly === 'true');
  return sendSuccess(res, registrations, 'GST registrations fetched');
});

export const getGstRegistrationHandler = asyncHandler(async (req: Request, res: Response) => {
  const registration = await svc.getGstRegistration(req.params.id);
  return sendSuccess(res, registration, 'GST registration fetched');
});

export const createGstRegistrationHandler = asyncHandler(async (req: Request, res: Response) => {
  const registration = await svc.createGstRegistration(req, req.body, req.meta);
  return sendSuccess(res, registration, 'GST registration created successfully', 201);
});

export const updateGstRegistrationHandler = asyncHandler(async (req: Request, res: Response) => {
  const registration = await svc.updateGstRegistration(req, req.params.id, req.body, req.meta);
  return sendSuccess(res, registration, 'GST registration updated successfully');
});

export const listGstHeadsHandler = asyncHandler(async (req: Request, res: Response) => {
  const heads = await svc.listGstHeads({
    category: req.query.category as GstHeadCategory | undefined,
    activeOnly: req.query.activeOnly === 'true',
  });
  return sendSuccess(res, heads, 'GST heads fetched');
});

export const getGstHeadHandler = asyncHandler(async (req: Request, res: Response) => {
  const head = await svc.getGstHead(req.params.id);
  return sendSuccess(res, head, 'GST head fetched');
});

export const createGstHeadHandler = asyncHandler(async (req: Request, res: Response) => {
  const head = await svc.createGstHead(req, req.body, req.meta);
  return sendSuccess(res, head, 'GST head created successfully', 201);
});

export const updateGstHeadHandler = asyncHandler(async (req: Request, res: Response) => {
  const head = await svc.updateGstHead(req, req.params.id, req.body, req.meta);
  return sendSuccess(res, head, 'GST head updated successfully');
});

export const deactivateGstHeadHandler = asyncHandler(async (req: Request, res: Response) => {
  const head = await svc.setGstHeadActive(req, req.params.id, false, req.meta);
  return sendSuccess(res, head, 'GST head deactivated');
});

export const activateGstHeadHandler = asyncHandler(async (req: Request, res: Response) => {
  const head = await svc.setGstHeadActive(req, req.params.id, true, req.meta);
  return sendSuccess(res, head, 'GST head activated');
});
