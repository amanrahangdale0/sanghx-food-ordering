import { supabase } from '@/integrations/supabase/client';
import type { RealtimeChannel } from '@supabase/supabase-js';

type RealtimeGuardOptions = {
  userId?: string | null;
  source: string;
  maxChannels?: number;
};

let activeChannels = 0;
const trackedChannels = new Set<RealtimeChannel>();
let lastSoftBlockLoggedAt: number | null = null;

const DEFAULT_MAX_CHANNELS = 10;

const logRealtimeSoftBlock = async (params: {
  source: string;
  userId?: string | null;
  limit: number;
  activeCount: number;
}) => {
  try {
    await supabase.from('system_errors').insert({
      source: params.source,
      user_id: params.userId ?? null,
      error_code: 'REALTIME_SUBSCRIPTION_LIMIT',
      error_message: 'Realtime subscription limit exceeded',
      context: {
        limit: params.limit,
        activeCount: params.activeCount,
      },
    });
  } catch (error) {
    console.error('Failed to log realtime subscription limit:', error);
  }
};

export const realtimeGuard = {
  createChannel: (
    name: string,
    options: RealtimeGuardOptions,
  ): RealtimeChannel | null => {
    const limit = options.maxChannels ?? DEFAULT_MAX_CHANNELS;
    if (activeChannels >= limit) {
      const now = Date.now();
      if (!lastSoftBlockLoggedAt || now - lastSoftBlockLoggedAt > 60000) {
        lastSoftBlockLoggedAt = now;
        logRealtimeSoftBlock({
          source: options.source,
          userId: options.userId,
          limit,
          activeCount: activeChannels,
        });
      }
      return null;
    }

    const channel = supabase.channel(name);
    trackedChannels.add(channel);
    activeChannels = trackedChannels.size;
    return channel;
  },
  removeChannel: (channel: RealtimeChannel | null | undefined) => {
    if (!channel) return;
    if (trackedChannels.has(channel)) {
      supabase.removeChannel(channel);
      trackedChannels.delete(channel);
      activeChannels = trackedChannels.size;
    } else {
      supabase.removeChannel(channel);
    }
  },
  getActiveCount: () => activeChannels,
};

