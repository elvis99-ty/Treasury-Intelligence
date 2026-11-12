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

      return next();
    } catch (error) {
      return res.status(401).json({ message: "Security clearance failed. Invalid or expired token." });
    }
  }

  return res.status(401).json({ message: "No security token detected. Access denied." });
};
