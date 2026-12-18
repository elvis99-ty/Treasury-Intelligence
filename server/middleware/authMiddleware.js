import jwt from 'jsonwebtoken';
import User from '../models/User.js';

export const protect = async (req, res, next) => {
  let token;

  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    try {
      token = req.headers.authorization.split(' ')[1];
      const secret = process.env.JWT_SECRET || 'super_something_very_special';
      const decoded = jwt.verify(token, secret);

      req.user = await User.findById(decoded.id).select('-password');

      if (!req.user) {
        return res.status(401).json({ message: "Security clearance failed. Node credentials revoked." });
      }

      if (req.user.isSuspended) {
        return res.status(403).json({
          message: "Your account has been suspended. Please contact the platform administrator.",
          code: 'ACCOUNT_SUSPENDED',
        });
      }

      return next();
    } catch (error) {
      return res.status(401).json({ message: "Security clearance failed. Invalid or expired token." });
    }
  }

  return res.status(401).json({ message: "No security token detected. Access denied." });
};

export const requireSuperAdmin = (req, res, next) => {
  if (!req.user || req.user.role !== 'superadmin') {
    return res.status(403).json({
      message: "Super Admin clearance required. Access denied.",
    });
  }
  return next();
};
