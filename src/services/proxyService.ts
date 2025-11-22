import { ProxyModel, Proxy } from '../models/proxyModel';
import { config } from '../config/config';

export class ProxyService {
  private proxyModel: ProxyModel;

  constructor() {
    this.proxyModel = new ProxyModel();
  }

  async getProxyByIndex(index: number): Promise<{ port: number; ip: string } | null> {
    const availableProxies = await this.proxyModel.getAvailableProxies();
    
    if (availableProxies.length === 0) {
      return null;
    }

    const proxyIndex = index % availableProxies.length;
    const selectedProxy = availableProxies[proxyIndex];

    await this.handleProxyUsage(selectedProxy);

    return {
      port: selectedProxy.port,
      ip: selectedProxy.ip
    };
  }

  private async handleProxyUsage(proxy: Proxy): Promise<void> {
    const now = new Date();
    const resetHours = config.proxy.useCountResetHours;
    
    // used_at이 없거나 reset 시간이 지난 경우
    if (!proxy.used_at) {
      await this.proxyModel.resetUseCount(proxy.port);
      return;
    }

    const usedAt = new Date(proxy.used_at);
    const hoursDiff = (now.getTime() - usedAt.getTime()) / (1000 * 60 * 60);

    if (hoursDiff >= resetHours) {
      // reset 시간이 지났으면 카운트 초기화
      await this.proxyModel.resetUseCount(proxy.port);
    } else {
      // reset 시간 내라면 카운트 증가
      const newCount = proxy.use_count + 1;
      await this.proxyModel.updateUseCount(proxy.port, newCount, proxy.used_at);

      // 최대 사용 횟수 도달 시 블록 처리
      if (newCount >= config.proxy.maxUseCount) {
        const blockUntil = new Date(now.getTime() + 60 * 60 * 1000); // 1시간 후
        await this.proxyModel.blockProxy(proxy.port, blockUntil.toISOString());
      }
    }
  }

  async blockProxy(port: number, blockHours: number): Promise<boolean> {
    const proxy = await this.proxyModel.findByPort(port);
    
    if (!proxy) {
      return false;
    }

    const blockUntil = new Date(Date.now() + blockHours * 60 * 60 * 1000);
    await this.proxyModel.blockProxy(port, blockUntil.toISOString());
    
    return true;
  }

  async getProxyInfo(): Promise<{
    enable: { count: number; proxy_list: any[] };
    disable: { count: number; proxy_list: any[] };
  }> {
    const availableProxies = await this.proxyModel.getAvailableProxies();
    const blockedProxies = await this.proxyModel.getBlockedProxies();

    const formatProxy = (proxy: Proxy) => ({
      port: proxy.port,
      ip: proxy.ip,
      use_count: proxy.use_count,
      used_at: proxy.used_at,
      block_at: proxy.block_at,
    });

    return {
      enable: {
        count: availableProxies.length,
        proxy_list: availableProxies.map(formatProxy),
      },
      disable: {
        count: blockedProxies.length,
        proxy_list: blockedProxies.map(formatProxy),
      },
    };
  }
}
