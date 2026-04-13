import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import api from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { useToast } from '@/hooks/use-toast'
import { RiMoneyDollarCircleLine, RiSearchLine } from 'react-icons/ri'
import { formatCurrency } from '@/lib/utils'

interface FeeRecord { _id: string; studentId: string; fullName: string; totalFees: number; paidAmount: number; dueAmount: number; course: { title: string }; batch: { title: string } }

export default function FeesPage() {
  const [paymentOpen, setPaymentOpen] = useState(false)
  const [selected, setSelected] = useState<FeeRecord | null>(null)
  const [amount, setAmount] = useState('')
  const [search, setSearch] = useState('')
  const { toast } = useToast()
  const qc = useQueryClient()

  const { data: fees = [], isLoading } = useQuery<FeeRecord[]>({ queryKey: ['fees'], queryFn: () => api.get('/fees').then(r => r.data) })

  const paymentMutation = useMutation({
    mutationFn: ({ studentId, amount }: { studentId: string; amount: number }) => api.post(`/fees/payment/${studentId}`, { amount }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['fees'] }); toast({ title: 'Payment recorded', variant: 'success' } as never); setPaymentOpen(false); setAmount('') },
    onError: () => toast({ title: 'Error', description: 'Payment failed', variant: 'destructive' }),
  })

  const openPayment = (f: FeeRecord) => { setSelected(f); setAmount(''); setPaymentOpen(true) }

  const filtered = fees.filter(f =>
    f.fullName?.toLowerCase().includes(search.toLowerCase()) ||
    f.studentId?.toLowerCase().includes(search.toLowerCase())
  )

  const totalCollected = fees.reduce((s, f) => s + f.paidAmount, 0)
  const totalDue = fees.reduce((s, f) => s + f.dueAmount, 0)

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-2">
        <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Total Collected</p><p className="text-xl font-bold text-emerald-600">{formatCurrency(totalCollected)}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Total Due</p><p className="text-xl font-bold text-red-500">{formatCurrency(totalDue)}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Students</p><p className="text-xl font-bold">{fees.length}</p></CardContent></Card>
      </div>

      <div className="relative w-64">
        <RiSearchLine className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input placeholder="Search..." value={search} onChange={e => setSearch(e.target.value)} className="pl-9" />
      </div>

      {isLoading ? <p className="text-sm text-muted-foreground">Loading...</p> : filtered.length === 0 ? (
        <Card><CardContent className="py-12 text-center text-muted-foreground">No fee records found.</CardContent></Card>
      ) : (
        <div className="grid gap-3">
          {filtered.map(f => (
            <Card key={f._id}>
              <CardContent className="p-4">
                <div className="flex items-center justify-between flex-wrap gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-900/30">
                      <RiMoneyDollarCircleLine className="text-emerald-600" />
                    </div>
                    <div>
                      <p className="font-semibold">{f.fullName} <span className="text-muted-foreground text-sm">({f.studentId})</span></p>
                      <p className="text-sm text-muted-foreground">{f.course?.title} · {f.batch?.title}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 flex-wrap">
                    <div className="text-sm space-y-0.5">
                      <div className="flex gap-6">
                        <span className="text-muted-foreground">Total:</span><span className="font-medium">{formatCurrency(f.totalFees)}</span>
                      </div>
                      <div className="flex gap-6">
                        <span className="text-muted-foreground">Paid:</span><span className="font-medium text-emerald-600">{formatCurrency(f.paidAmount)}</span>
                      </div>
                      <div className="flex gap-6">
                        <span className="text-muted-foreground">Due:</span><span className="font-medium text-red-500">{formatCurrency(f.dueAmount)}</span>
                      </div>
                    </div>
                    <Badge variant={f.dueAmount === 0 ? 'success' : 'warning'}>{f.dueAmount === 0 ? 'Cleared' : 'Pending'}</Badge>
                    {f.dueAmount > 0 && (
                      <Button size="sm" onClick={() => openPayment(f)}>Add Payment</Button>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={paymentOpen} onOpenChange={setPaymentOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Record Payment - {selected?.fullName}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="rounded-lg bg-muted p-3 text-sm space-y-1">
              <div className="flex justify-between"><span>Total Fees:</span><span>{formatCurrency(selected?.totalFees || 0)}</span></div>
              <div className="flex justify-between"><span>Already Paid:</span><span className="text-emerald-600">{formatCurrency(selected?.paidAmount || 0)}</span></div>
              <div className="flex justify-between font-semibold"><span>Due Amount:</span><span className="text-red-500">{formatCurrency(selected?.dueAmount || 0)}</span></div>
            </div>
            <div className="space-y-2">
              <Label>Payment Amount (INR)</Label>
              <Input type="number" max={selected?.dueAmount} placeholder="Enter amount" value={amount} onChange={e => setAmount(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPaymentOpen(false)}>Cancel</Button>
            <Button disabled={!amount || paymentMutation.isPending} onClick={() => selected && paymentMutation.mutate({ studentId: selected.studentId, amount: Number(amount) })}>
              Record Payment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
