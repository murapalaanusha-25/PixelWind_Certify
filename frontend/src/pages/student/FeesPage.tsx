import { useQuery } from '@tanstack/react-query'
import api from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { formatCurrency } from '@/lib/utils'
import { RiMoneyDollarCircleLine } from 'react-icons/ri'

export default function StudentFeesPage() {
  const { data, isLoading } = useQuery({ queryKey: ['student-fees'], queryFn: () => api.get('/student/fees').then(r => r.data) })

  const paidPct = data ? Math.round((data.paidAmount / (data.totalFees || 1)) * 100) : 0

  return (
    <div className="space-y-4 max-w-lg">
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-100 dark:bg-emerald-900/30">
              <RiMoneyDollarCircleLine className="text-emerald-600 text-xl" />
            </div>
            <CardTitle>Fee Summary</CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? <p className="text-sm text-muted-foreground">Loading...</p> : (
            <div className="space-y-4">
              <div className="space-y-3">
                <div className="flex justify-between items-center py-2 border-b">
                  <span className="text-muted-foreground">Total Fees</span>
                  <span className="font-semibold">{formatCurrency(data.totalFees)}</span>
                </div>
                <div className="flex justify-between items-center py-2 border-b">
                  <span className="text-muted-foreground">Amount Paid</span>
                  <span className="font-semibold text-emerald-600">{formatCurrency(data.paidAmount)}</span>
                </div>
                <div className="flex justify-between items-center py-2">
                  <span className="text-muted-foreground">Due Amount</span>
                  <span className={`font-semibold ${data.dueAmount > 0 ? 'text-red-500' : 'text-emerald-600'}`}>{formatCurrency(data.dueAmount)}</span>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-sm mb-2">
                  <span>Payment Progress</span>
                  <span>{paidPct}%</span>
                </div>
                <div className="h-3 w-full rounded-full bg-muted overflow-hidden">
                  <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${paidPct}%` }} />
                </div>
              </div>

              <div className="flex justify-center pt-2">
                <Badge variant={data.dueAmount === 0 ? 'success' : 'warning'} className="text-sm px-4 py-1">
                  {data.dueAmount === 0 ? 'Fees Fully Paid' : 'Payment Pending'}
                </Badge>
              </div>

              {data.dueAmount > 0 && (
                <p className="text-sm text-muted-foreground text-center">
                  Please contact admin to clear your pending fees of {formatCurrency(data.dueAmount)}.
                </p>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
