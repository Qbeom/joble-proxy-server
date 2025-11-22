import { Router, Request, Response } from 'express';
import { ProxyService } from '../services/proxyService';

const router = Router();
const proxyService = new ProxyService();

// GET /api/proxy/:index - 프록시 가져오기 및 사용 카운트 증가
router.get('/:index', async (req: Request, res: Response) => {
  try {
    const index = parseInt(req.params.index);

    if (isNaN(index) || index < 0) {
      res.status(400).json({
        success: false,
        error: 'Invalid index parameter',
      });
      return;
    }

    const proxy = await proxyService.getProxyByIndex(index);

    if (!proxy) {
      res.status(503).json({
        success: false,
        error: 'No available proxy',
      });
      return;
    }

    res.json({
      success: true,
      port: proxy.port,
    });
  } catch (error) {
    console.error('Error getting proxy:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
    });
  }
});

// POST /api/proxy/block - 프록시 블락 처리
router.post('/block', async (req: Request, res: Response) => {
  try {
    const { port, hour } = req.body;

    if (!port || !hour) {
      res.status(400).json({
        success: false,
        error: 'Missing required parameters: port and hour',
      });
      return;
    }

    const portNum = parseInt(port);
    const hourNum = parseFloat(hour);

    if (isNaN(portNum) || isNaN(hourNum) || hourNum <= 0) {
      res.status(400).json({
        success: false,
        error: 'Invalid port or hour parameter',
      });
      return;
    }

    const result = await proxyService.blockProxy(portNum, hourNum);

    if (!result) {
      res.status(404).json({
        success: false,
        error: 'Proxy not found',
      });
      return;
    }

    res.json({
      success: true,
      message: `Proxy on port ${portNum} blocked for ${hourNum} hours`,
    });
  } catch (error) {
    console.error('Error blocking proxy:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
    });
  }
});

// GET /api/proxy/ - 프록시 정보 출력
router.get('/', async (req: Request, res: Response) => {
  try {
    const proxyInfo = await proxyService.getProxyInfo();
    res.json(proxyInfo);
  } catch (error) {
    console.error('Error getting proxy info:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
    });
  }
});

export default router;
