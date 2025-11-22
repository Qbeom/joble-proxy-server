import { Request, Response, NextFunction } from 'express';
import { config } from '../config/config';

export function ipWhitelistMiddleware(req: Request, res: Response, next: NextFunction): void {
  const clientIp = req.ip || req.socket.remoteAddress || '';
  
  // IPv6 형식에서 IPv4 추출 (::ffff:192.168.1.1 -> 192.168.1.1)
  const normalizedIp = clientIp.replace(/^::ffff:/, '');
  
  const isAllowed = config.security.allowedIps.some(allowedIp => {
    return normalizedIp === allowedIp || clientIp === allowedIp;
  });

  if (!isAllowed) {
    console.log(`Blocked request from unauthorized IP: ${normalizedIp}`);
    res.status(403).json({
      success: false,
      error: 'Forbidden: IP not allowed',
    });
    return;
  }

  next();
}
