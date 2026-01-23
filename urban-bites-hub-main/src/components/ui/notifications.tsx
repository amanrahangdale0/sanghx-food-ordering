import React, { useEffect, useState } from "react";
import { Bell, CheckCircle2, AlertTriangle, Info, XCircle } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { realtimeGuard } from "@/lib/realtime";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";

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

export const NotificationBell = () => {
  const { user, profile } = useAuth();
  const { toast } = useToast();
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!user) return;

    // Initial count
    const fetchUnread = async () => {
      const { count } = await supabase
        .from("notifications")
        .select("*", { count: "exact", head: true })
        .eq("is_read", false);
      setUnreadCount(count || 0);
    };
    fetchUnread();

    // Check opt-in preference
    if (profile?.notifications_opt_in === false) return;

    // Subscribe to changes
    const channel = realtimeGuard.createChannel(`notifications-bell-${user.id}`, {
      userId: user.id,
      source: "notification-bell",
    });

    if (!channel) return;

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
          fetchUnread();
          // Show in-app alert (toast) for new notifications
          if (payload.eventType === 'INSERT') {
             const newNotif = payload.new as NotificationRow;
             toast({
               title: newNotif.title,
               description: newNotif.message,
               variant: getVariant(newNotif.type) === 'error' ? 'destructive' : 'default',
             });
          }
        }
      )
      .subscribe();

    return () => {
      realtimeGuard.removeChannel(channel);
    };
  }, [user, profile, toast]);

  if (!user) return null;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative">
          <Bell className="h-5 w-5" />
          {unreadCount > 0 && (
            <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-destructive animate-pulse" />
          )}
          <span className="sr-only">Notifications</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-0" align="end">
        <NotificationsPanel className="border-0 shadow-none" />
      </PopoverContent>
    </Popover>
  );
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
  const [activeTab, setActiveTab] = useState("all");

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

  const filteredNotifications = notifications.filter((n) => {
    if (activeTab === "all") return true;
    const isOrder = n.title.toLowerCase().includes("order") || 
                    (n.data as any)?.order_id || 
                    n.type.includes("order");
    if (activeTab === "orders") return isOrder;
    if (activeTab === "system") return !isOrder;
    return true;
  });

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
          className="h-7 text-xs"
        >
          {marking ? "..." : "Mark all read"}
        </Button>
      </div>

      <Tabs defaultValue="all" value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-3 h-8">
          <TabsTrigger value="all" className="text-xs">All</TabsTrigger>
          <TabsTrigger value="orders" className="text-xs">Orders</TabsTrigger>
          <TabsTrigger value="system" className="text-xs">System</TabsTrigger>
        </TabsList>
      </Tabs>

      {loading ? (
        <div className="space-y-2">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : filteredNotifications.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-8 text-center text-muted-foreground">
          <div className="w-12 h-12 rounded-full bg-muted/50 flex items-center justify-center mb-2">
            <Bell className="w-5 h-5 opacity-50" />
          </div>
          <p className="text-sm">{emptyMessage}</p>
        </div>
      ) : (
        <ScrollArea className="h-[300px] pr-4">
          <div className="space-y-2">
            {filteredNotifications.map((notification) => {
              const variant = getVariant(notification.type);
              const createdAt = new Date(notification.created_at);
              return (
                <div
                  key={notification.id}
                  className={cn(
                    "flex items-start gap-3 rounded-lg border p-3 text-sm transition-colors",
                    !notification.is_read ? "bg-muted/40 border-primary/20" : "border-border/40 hover:bg-muted/20"
                  )}
                >
                  <div className="mt-0.5">{iconForVariant(variant)}</div>
                  <div className="flex-1 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className={cn("font-medium leading-none", !notification.is_read && "text-primary")}>
                        {notification.title}
                      </p>
                      <span className="text-[10px] text-muted-foreground whitespace-nowrap">
                        {createdAt.toLocaleTimeString("en-IN", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground leading-snug">{notification.message}</p>
                    <div className="flex items-center gap-2 mt-1.5">
                      {(notification.data as any)?.order_id && (
                        <Badge variant="outline" className="text-[10px] h-5 px-1.5">
                          #{((notification.data as any).order_number ?? "").slice(-6)}
                        </Badge>
                      )}
                      {!notification.is_read && (
                        <span className="w-1.5 h-1.5 rounded-full bg-primary" />
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </ScrollArea>
      )}
    </GlassCard>
  );
};
