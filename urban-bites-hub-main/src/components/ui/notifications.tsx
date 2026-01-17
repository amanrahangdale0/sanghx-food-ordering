import React, { useEffect, useState } from "react";
import { Bell, CheckCircle2, AlertTriangle, Info, XCircle } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { realtimeGuard } from "@/lib/realtime";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

type NotificationRow = Database["public"]["Tables"]["notifications"]["Row"];

type NotificationVariant = "info" | "success" | "warning" | "error";

type NotificationsPanelProps = {
  title?: string;
  limit?: number;
  emptyMessage?: string;
  className?: string;
};

const getVariant = (type: string | null): NotificationVariant => {
  if (type === "success") return "success";
  if (type === "warning") return "warning";
  if (type === "error" || type === "destructive") return "error";
  return "info";
};

const iconForVariant = (variant: NotificationVariant) => {
  if (variant === "success") return <CheckCircle2 className="w-4 h-4 text-emerald-500" />;
  if (variant === "warning") return <AlertTriangle className="w-4 h-4 text-yellow-500" />;
  if (variant === "error") return <XCircle className="w-4 h-4 text-red-500" />;
  return <Info className="w-4 h-4 text-blue-500" />;
};

const badgeClassesForVariant = (variant: NotificationVariant) => {
  if (variant === "success") return "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400";
  if (variant === "warning") return "bg-yellow-500/10 text-yellow-600 dark:text-yellow-400";
  if (variant === "error") return "bg-red-500/10 text-red-600 dark:text-red-400";
  return "bg-blue-500/10 text-blue-600 dark:text-blue-400";
};

export const NotificationsPanel: React.FC<NotificationsPanelProps> = ({
  title = "Notifications",
  limit = 20,
  emptyMessage = "You have no notifications yet.",
  className,
}) => {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [marking, setMarking] = useState(false);

  useEffect(() => {
    if (!user) return;

    let isCancelled = false;

    const load = async () => {
      setLoading(true);
      const { data, error } = await supabase
        .from("notifications")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(limit);

      if (!isCancelled) {
        if (error) {
          console.error("Failed to load notifications:", error);
          setNotifications([]);
        } else {
          setNotifications(data ?? []);
        }
        setLoading(false);
      }
    };

    load();

    const channel = realtimeGuard.createChannel(`notifications-user-${user.id}`, {
      userId: user.id,
      source: "notifications-panel",
    });

    if (!channel) {
      return () => {
        isCancelled = true;
      };
    }

    channel
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${user.id}`,
        },
        (payload) => {
          setNotifications((current) => {
            if (payload.eventType === "INSERT") {
              const next = [payload.new as NotificationRow, ...current];
              return next.slice(0, limit);
            }
            if (payload.eventType === "UPDATE") {
              return current.map((n) => (n.id === payload.new.id ? (payload.new as NotificationRow) : n));
            }
            if (payload.eventType === "DELETE") {
              return current.filter((n) => n.id !== payload.old.id);
            }
            return current;
          });
        },
      )
      .subscribe();

    return () => {
      isCancelled = true;
      realtimeGuard.removeChannel(channel);
    };
  }, [user, limit]);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const handleMarkAllRead = async () => {
    if (!user) return;
    const unreadIds = notifications.filter((n) => !n.is_read).map((n) => n.id);
    if (!unreadIds.length) return;
    setMarking(true);
    const { error } = await supabase
      .from("notifications")
      .update({ is_read: true })
      .in("id", unreadIds);
    if (error) {
      console.error("Failed to mark notifications as read:", error);
    } else {
      setNotifications((current) => current.map((n) => (unreadIds.includes(n.id) ? { ...n, is_read: true } : n)));
    }
    setMarking(false);
  };

  return (
    <GlassCard className={cn("p-4 space-y-4", className)}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
            <Bell className="w-4 h-4 text-primary" />
          </div>
          <div>
            <p className="font-semibold text-sm">{title}</p>
            <p className="text-xs text-muted-foreground">
              {unreadCount > 0 ? `${unreadCount} unread` : "All caught up"}
            </p>
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={handleMarkAllRead}
          disabled={marking || unreadCount === 0 || loading}
        >
          {marking ? "Updating..." : "Mark all read"}
        </Button>
      </div>

      {loading ? (
        <div className="space-y-2">
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      ) : notifications.length === 0 ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Info className="w-4 h-4" />
          <span>{emptyMessage}</span>
        </div>
      ) : (
        <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
          {notifications.map((notification) => {
            const variant = getVariant(notification.type);
            const createdAt = new Date(notification.created_at);
            return (
              <div
                key={notification.id}
                className={cn(
                  "flex items-start gap-3 rounded-md border border-border/60 px-3 py-2 text-sm",
                  !notification.is_read && "bg-muted/40",
                )}
              >
                <div className="mt-0.5">{iconForVariant(variant)}</div>
                <div className="flex-1 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-medium leading-snug">{notification.title}</p>
                    <span className="text-[10px] text-muted-foreground whitespace-nowrap">
                      {createdAt.toLocaleTimeString("en-IN", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">{notification.message}</p>
                  <div className="flex items-center justify-between mt-1">
                    {notification.event_type && (
                      <Badge className={cn("text-[10px] font-normal", badgeClassesForVariant(variant))}>
                        {notification.event_type.replace(/_/g, " ")}
                      </Badge>
                    )}
                    {notification.data && (notification.data as any).order_id && (
                      <span className="text-[11px] text-primary">
                        Order {(notification.data as any).order_number ?? ""}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </GlassCard>
  );
};
