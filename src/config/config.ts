import dotenv from 'dotenv';

dotenv.config();

export const config = {
  server: {
    mainIp: process.env.MAIN_IP || '101.250.50.30',
    apiPort: parseInt(process.env.API_PORT || '9080'),
    proxyStartPort: parseInt(process.env.PROXY_START_PORT || '9400'),
  },
  
  proxy: {
    ipList: (process.env.PROXY_IP || '').split(',').map(ip => ip.trim()).filter(ip => ip),
    maxUseCount: parseInt(process.env.MAX_USE_COUNT || '10'),
    useCountResetHours: parseInt(process.env.USE_COUNT_RESET_HOURS || '1'),
  },
  
  security: {
    allowedIps: (process.env.ALLOWED_IPS || '127.0.0.1').split(',').map(ip => ip.trim()),
  },
  
  database: {
    path: process.env.DB_PATH || './proxy.db',
  },
  
  logging: {
    level: process.env.LOG_LEVEL || 'info',
  },
};

// IP 리스트 가져오기
export function getProxyIpList(): string[] {
  return config.proxy.ipList;
}
