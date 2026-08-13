import { Request, Response, NextFunction } from 'express';
import { config } from '../config/config';
import { isIpAllowed, normalizeIp } from '../utils/ipAccess';

export function ipWhitelistMiddleware(req: Request, res: Response, next: NextFunction): void {
  const clientIp = req.ip || req.socket.remoteAddress || '';
  const normalizedIp = normalizeIp(clientIp);

  if (!isIpAllowed(normalizedIp, config.security.allowedIps, config.security.allowLoopback)) {
    console.log(`Blocked request from unauthorized IP: ${normalizedIp}`);
    res.status(403).json({
      success: false,
      error: 'Forbidden: IP not allowed',
    });
    return;
  }

  next();
}
