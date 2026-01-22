import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2, DollarSign } from "lucide-react";

const FinancePanel = () => {
  const { data: stats, isLoading } = useQuery({
    queryKey: ["admin-finance-stats"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_finance_stats");
      if (error) throw error;
      return data;
    },
  });

  if (isLoading) {
    return <div className="flex justify-center p-8"><Loader2 className="h-8 w-8 animate-spin" /></div>;
  }

  const totalRevenue = stats?.reduce((acc: number, curr: any) => acc + curr.total_revenue, 0) || 0;
  const totalCommission = stats?.reduce((acc: number, curr: any) => acc + curr.commission, 0) || 0;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Revenue</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">${totalRevenue.toFixed(2)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Commission (15%)</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">${totalCommission.toFixed(2)}</div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Restaurant Performance & Payouts</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Restaurant</TableHead>
                <TableHead>Orders</TableHead>
                <TableHead>Total Revenue</TableHead>
                <TableHead>Commission (15%)</TableHead>
                <TableHead>Payout (85%)</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {stats?.map((stat: any) => (
                <TableRow key={stat.restaurant_id}>
                  <TableCell className="font-medium">{stat.restaurant_name}</TableCell>
                  <TableCell>{stat.total_orders}</TableCell>
                  <TableCell>${stat.total_revenue.toFixed(2)}</TableCell>
                  <TableCell className="text-red-500">-${stat.commission.toFixed(2)}</TableCell>
                  <TableCell className="text-green-600 font-bold">${stat.payout.toFixed(2)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
};

export default FinancePanel;
