const express = require('express');
const { z } = require('zod');
const { authenticate } = require('../middleware/authenticate');
const { authorize } = require('../middleware/authorize');

const router = express.Router();

const projectSchema = z.object({
  name: z.string().min(1).max(120),
  description: z.string().max(500).optional(),
  status: z.enum(['active', 'archived']).optional(),
});

router.use(authenticate);

router.get('/', authorize('projects', 'read'), async (req, res, next) => {
  try {
    const { Project } = req.tenantModels;
    const projects = await Project.find().sort({ createdAt: -1 }).lean();
    return res.json({ projects });
  } catch (err) {
    return next(err);
  }
});

router.get('/:id', authorize('projects', 'read'), async (req, res, next) => {
  try {
    const { Project } = req.tenantModels;
    const project = await Project.findById(req.params.id).lean();
    if (!project) {
      return res.status(404).json({ error: 'Project not found' });
    }
    return res.json({ project });
  } catch (err) {
    return next(err);
  }
});

router.post('/', authorize('projects', 'create'), async (req, res, next) => {
  try {
    const data = projectSchema.parse(req.body);
    const { Project } = req.tenantModels;
    const project = await Project.create({
      ...data,
      createdBy: req.user.id,
    });
    return res.status(201).json({ project });
  } catch (err) {
    return next(err);
  }
});

router.put('/:id', authorize('projects', 'update'), async (req, res, next) => {
  try {
    const data = projectSchema.partial().parse(req.body);
    const { Project } = req.tenantModels;
    const project = await Project.findByIdAndUpdate(req.params.id, data, {
      new: true,
      runValidators: true,
    });
    if (!project) {
      return res.status(404).json({ error: 'Project not found' });
    }
    return res.json({ project });
  } catch (err) {
    return next(err);
  }
});

router.delete('/:id', authorize('projects', 'delete'), async (req, res, next) => {
  try {
    const { Project } = req.tenantModels;
    const project = await Project.findByIdAndDelete(req.params.id);
    if (!project) {
      return res.status(404).json({ error: 'Project not found' });
    }
    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
