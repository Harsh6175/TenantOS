const express = require('express');
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const { PERMISSIONS } = require('../config/permissions');
const { authenticate } = require('../middleware/authenticate');
const { authorize } = require('../middleware/authorize');

const router = express.Router();

const roleSchema = z.object({
  name: z.string().min(2).max(50),
  description: z.string().max(200).optional(),
  permissions: z.array(z.enum(PERMISSIONS)).min(1),
});

const createUserSchema = z.object({
  name: z.string().min(2).max(80),
  email: z.string().email(),
  password: z.string().min(6).max(100),
  roleId: z.string().min(1),
});

const assignRoleSchema = z.object({
  roleId: z.string().min(1),
});

router.use(authenticate);

router.get('/permissions', authorize('roles', 'read'), (req, res) => {
  return res.json({ permissions: PERMISSIONS });
});

router.get('/roles', authorize('roles', 'read'), async (req, res, next) => {
  try {
    const { Role } = req.tenantModels;
    const roles = await Role.find().sort({ createdAt: 1 }).lean();
    return res.json({ roles });
  } catch (err) {
    return next(err);
  }
});

router.post('/roles', authorize('roles', 'manage'), async (req, res, next) => {
  try {
    const data = roleSchema.parse(req.body);
    const { Role } = req.tenantModels;
    const role = await Role.create(data);
    return res.status(201).json({ role });
  } catch (err) {
    return next(err);
  }
});

router.put('/roles/:id', authorize('roles', 'manage'), async (req, res, next) => {
  try {
    const data = roleSchema.partial().parse(req.body);
    const { Role } = req.tenantModels;
    const role = await Role.findByIdAndUpdate(req.params.id, data, {
      new: true,
      runValidators: true,
    });
    if (!role) {
      return res.status(404).json({ error: 'Role not found' });
    }
    return res.json({ role });
  } catch (err) {
    return next(err);
  }
});

router.delete('/roles/:id', authorize('roles', 'manage'), async (req, res, next) => {
  try {
    const { Role, User } = req.tenantModels;
    const role = await Role.findById(req.params.id);
    if (!role) {
      return res.status(404).json({ error: 'Role not found' });
    }
    if (role.isSystem) {
      return res.status(400).json({ error: 'System role cannot be deleted' });
    }
    const assigned = await User.exists({ role: role._id });
    if (assigned) {
      return res.status(400).json({ error: 'Reassign users before deleting this role' });
    }
    await role.deleteOne();
    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
});

router.get('/users', authorize('users', 'read'), async (req, res, next) => {
  try {
    const { User } = req.tenantModels;
    const users = await User.find()
      .select('-passwordHash')
      .populate('role', 'name permissions')
      .sort({ createdAt: 1 })
      .lean();
    return res.json({ users });
  } catch (err) {
    return next(err);
  }
});

router.post('/users', authorize('users', 'manage'), async (req, res, next) => {
  try {
    const data = createUserSchema.parse(req.body);
    const { User, Role } = req.tenantModels;

    const role = await Role.findById(data.roleId);
    if (!role) {
      return res.status(404).json({ error: 'Role not found' });
    }

    const passwordHash = await bcrypt.hash(data.password, 10);
    const user = await User.create({
      name: data.name,
      email: data.email,
      passwordHash,
      role: role._id,
    });

    return res.status(201).json({
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: role.name,
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.patch('/users/:id/role', authorize('users', 'manage'), async (req, res, next) => {
  try {
    const { roleId } = assignRoleSchema.parse(req.body);
    const { User, Role } = req.tenantModels;

    const role = await Role.findById(roleId);
    if (!role) {
      return res.status(404).json({ error: 'Role not found' });
    }

    const user = await User.findByIdAndUpdate(
      req.params.id,
      { role: role._id },
      { new: true }
    )
      .select('-passwordHash')
      .populate('role', 'name permissions');

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    return res.json({ user });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
