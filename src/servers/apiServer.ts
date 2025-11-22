import express, { Express } from 'express';
import { config } from '../config/config';
import { ipWhitelistMiddleware } from '../middleware/ipWhitelist';
import proxyRoutes from '../routes/proxyRoutes';

export class ApiServer {
  private app: Express;

  constructor() {
    this.app = express();
    this.setupMiddleware();
    this.setupRoutes();
  }

  private setupMiddleware(): void {
    this.app.use(express.json());
    this.app.use(express.urlencoded({ extended: true }));
    this.app.set('trust proxy', true); // IP 주소를 정확히 가져오기 위함
    
    // IP 화이트리스트 미들웨어 적용
    this.app.use(ipWhitelistMiddleware);
  }

  private setupRoutes(): void {
    // 프록시 API 라우트
    this.app.use('/api/proxy', proxyRoutes);

    // Health check
    this.app.get('/health', (req, res) => {
      res.json({ status: 'ok', timestamp: new Date().toISOString() });
    });
  }

  start(): Promise<void> {
    return new Promise((resolve) => {
      this.app.listen(config.server.apiPort, config.server.mainIp, () => {
        console.log(`API Server running on ${config.server.mainIp}:${config.server.apiPort}`);
        resolve();
      });
    });
  }
}
