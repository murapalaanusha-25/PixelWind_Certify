import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import api from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useToast } from '@/hooks/use-toast'
import { RiAddLine, RiCalendarCheckLine, RiUserLine } from 'react-icons/ri'
import { formatDate, formatDateTime } from '@/lib/utils'

interface AttRecord {
  _id: string; studentId: string; attendanceDate: string; status: 'PRESENT' | 'ABSENT' | 'LATE'
  markedByUsername: string; markedByEmployeeId: string; markedByRole: string; markedAt: string
  student: { fullName: string; studentId: string }; batch: { title: string }
}
interface Student { _id: string; studentId: string; fullName: string; batch: { _id: string; title: string } }
interface Batch { _id: string; title: string }

const statusVariant: Record<string, 'success' | 'danger' | 'warning'> = { PRESENT: 'success', ABSENT: 'danger', LATE: 'warning' }

export default function AttendancePage() {
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ studentId: '', batchId: '', date: new Date().toISOString().slice(0, 10), status: 'PRESENT' })
  const [filterDate, setFilterDate] = useState('')
  const { toast } = useToast()
  const qc = useQueryClient()

  const params = filterDate ? `?date=${filterDate}` : ''
  const { data: records = [], isLoading } = useQuery<AttRecord[]>({ queryKey: ['attendance', filterDate], queryFn: () => api.get(`/attendance${params}`).then(r => r.data) })
  const { data: students = [] } = useQuery<Student[]>({ queryKey: ['students'], queryFn: () => api.get('/admin').then(r => r.data) })
  const { data: batches = [] } = useQuery<Batch[]>({ queryKey: ['batches'], queryFn: () => api.get('/batches').then(r => r.data) })

  const markMutation = useMutation({
    mutationFn: (d: typeof form) => api.post('/attendance', d),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['attendance'] }); toast({ title: 'Attendance marked', variant: 'success' } as never); setOpen(false) },
    onError: (e: unknown) => { const msg = (e as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Failed'; toast({ title: 'Error', description: msg, variant: 'destructive' }) },
  })

  const selectedStudent = students.find(s => s.studentId === form.studentId)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3 justify-between items-center">
        <div className="flex items-center gap-2">
          <Label>Filter by Date:</Label>
          <Input type="date" value={filterDate} onChange={e => setFilterDate(e.target.value)} className="w-44" />
          {filterDate && <Button variant="outline" size="sm" onClick={() => setFilterDate('')}>Clear</Button>}
        </div>
        <Button onClick={() => setOpen(true)}><RiAddLine className="mr-2" /> Mark Attendance</Button>
      </div>

      {isLoading ? <p className="text-sm text-muted-foreground">Loading...</p> : records.length === 0 ? (
        <Card><CardContent className="py-12 text-center text-muted-foreground">No attendance records found.</CardContent></Card>
      ) : (
        <div className="grid gap-3">
          {records.map(r => (
            <Card key={r._id}>
              <CardContent className="p-4">
                <div className="flex items-center justify-between flex-wrap gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-100 dark:bg-blue-900/30">
                      <RiUserLine className="text-blue-600" />
                    </div>
                    <div>
                      <p className="font-semibold">{r.student?.fullName} <span className="text-muted-foreground font-normal text-sm">({r.studentId})</span></p>
                      <p className="text-sm text-muted-foreground">{r.batch?.title} · {formatDate(r.attendanceDate)}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Marked by: {r.markedByUsername} · {r.markedByEmployeeId} · {formatDateTime(r.markedAt)}
                      </p>
                    </div>
                  </div>
                  <Badge variant={statusVariant[r.status]}>{r.status}</Badge>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Mark Attendance</DialogTitle></DialogHeader>
          <form onSubmit={e => { e.preventDefault(); markMutation.mutate(form) }} className="space-y-4">
            <div className="space-y-2">
              <Label>Student</Label>
              <Select value={form.studentId} onValueChange={v => {
                const s = students.find(st => st.studentId === v)
                setForm(f => ({ ...f, studentId: v, batchId: s?.batch?._id || '' }))
              }}>
                <SelectTrigger><SelectValue placeholder="Select student" /></SelectTrigger>
                <SelectContent>{students.map(s => <SelectItem key={s.studentId} value={s.studentId}>{s.fullName} ({s.studentId})</SelectItem>)}</SelectContent>
              </Select>
            </div>
            {selectedStudent && <p className="text-sm text-muted-foreground">Batch: {selectedStudent.batch?.title}</p>}
            <div className="space-y-2">
              <Label>Batch</Label>
              <Select value={form.batchId} onValueChange={v => setForm(f => ({ ...f, batchId: v }))}>
                <SelectTrigger><SelectValue placeholder="Select batch" /></SelectTrigger>
                <SelectContent>{batches.map(b => <SelectItem key={b._id} value={b._id}>{b.title}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2"><Label>Date</Label><Input required type="date" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))} /></div>
              <div className="space-y-2">
                <Label>Status</Label>
                <Select value={form.status} onValueChange={v => setForm(f => ({ ...f, status: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="PRESENT">Present</SelectItem>
                    <SelectItem value="ABSENT">Absent</SelectItem>
                    <SelectItem value="LATE">Late</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={markMutation.isPending}>Mark Attendance</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
