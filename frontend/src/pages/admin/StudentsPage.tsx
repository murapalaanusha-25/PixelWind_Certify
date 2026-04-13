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
import { RiAddLine, RiEditLine, RiDeleteBinLine, RiGraduationCapLine, RiSearchLine } from 'react-icons/ri'
import { formatDate, formatCurrency } from '@/lib/utils'

interface Student {
  _id: string; studentId: string; fullName: string; email: string; phone: string
  course: { _id: string; title: string }; batch: { _id: string; title: string; startDate: string; endDate: string }
  totalFees: number; paidAmount: number; isActive: boolean; createdAt: string
}
interface Course { _id: string; title: string }
interface Batch { _id: string; title: string }

const emptyForm = { fullName: '', email: '', phone: '', course: '', batch: '', totalFees: '', temporaryPassword: '' }

export default function StudentsPage() {
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Student | null>(null)
  const [form, setForm] = useState(emptyForm)
  const [search, setSearch] = useState('')
  const { toast } = useToast()
  const qc = useQueryClient()

  const { data: students = [], isLoading } = useQuery<Student[]>({ queryKey: ['students'], queryFn: () => api.get('/admin').then(r => r.data) })
  const { data: courses = [] } = useQuery<Course[]>({ queryKey: ['courses'], queryFn: () => api.get('/courses').then(r => r.data) })
  const { data: batches = [] } = useQuery<Batch[]>({ queryKey: ['batches'], queryFn: () => api.get('/batches').then(r => r.data) })

  const createMutation = useMutation({
    mutationFn: (data: typeof form) => api.post('/admin', { ...data, totalFees: Number(data.totalFees) }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['students'] }); toast({ title: 'Student created', variant: 'success' } as never); setOpen(false); setForm(emptyForm) },
    onError: (e: unknown) => { const msg = (e as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Failed'; toast({ title: 'Error', description: msg, variant: 'destructive' }) },
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<typeof form> }) => api.put(`/admin/${id}`, { ...data, totalFees: data.totalFees ? Number(data.totalFees) : undefined }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['students'] }); toast({ title: 'Student updated', variant: 'success' } as never); setOpen(false); setEditing(null) },
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/admin/${id}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['students'] }); toast({ title: 'Student removed', variant: 'success' } as never) },
  })

  const openCreate = () => { setEditing(null); setForm(emptyForm); setOpen(true) }
  const openEdit = (s: Student) => {
    setEditing(s)
    setForm({ fullName: s.fullName, email: s.email, phone: s.phone, course: s.course._id, batch: s.batch._id, totalFees: String(s.totalFees), temporaryPassword: '' })
    setOpen(true)
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (editing) updateMutation.mutate({ id: editing._id, data: form })
    else createMutation.mutate(form)
  }

  const filtered = students.filter(s =>
    s.fullName.toLowerCase().includes(search.toLowerCase()) ||
    s.studentId.toLowerCase().includes(search.toLowerCase()) ||
    s.email.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3 justify-between items-center">
        <div className="relative">
          <RiSearchLine className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Search students..." value={search} onChange={e => setSearch(e.target.value)} className="pl-9 w-64" />
        </div>
        <Button onClick={openCreate}><RiAddLine className="mr-2" /> Add Student</Button>
      </div>

      {isLoading ? <p className="text-muted-foreground text-sm">Loading...</p> : filtered.length === 0 ? (
        <Card><CardContent className="py-12 text-center text-muted-foreground">No students found.</CardContent></Card>
      ) : (
        <div className="grid gap-3">
          {filtered.map(s => (
            <Card key={s._id}>
              <CardContent className="p-4">
                <div className="flex items-center justify-between flex-wrap gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-900/30">
                      <RiGraduationCapLine className="text-emerald-600" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-semibold">{s.fullName}</p>
                        <Badge variant="outline" className="text-xs">{s.studentId}</Badge>
                      </div>
                      <p className="text-sm text-muted-foreground">{s.email} · {s.phone}</p>
                      <p className="text-xs text-muted-foreground">{s.course?.title} · {s.batch?.title}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 flex-wrap">
                    <div className="text-right">
                      <p className="text-sm font-medium">{formatCurrency(s.paidAmount)} / {formatCurrency(s.totalFees)}</p>
                      <p className="text-xs text-muted-foreground">Due: {formatCurrency(s.totalFees - s.paidAmount)}</p>
                    </div>
                    <Badge variant={s.totalFees - s.paidAmount === 0 ? 'success' : 'warning'}>
                      {s.totalFees - s.paidAmount === 0 ? 'Fees Cleared' : 'Fees Pending'}
                    </Badge>
                    <p className="text-xs text-muted-foreground hidden md:block">Joined {formatDate(s.createdAt)}</p>
                    <Button size="sm" variant="outline" onClick={() => openEdit(s)}><RiEditLine /></Button>
                    <Button size="sm" variant="outline" className="text-destructive" onClick={() => deleteMutation.mutate(s._id)}><RiDeleteBinLine /></Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>{editing ? 'Edit Student' : 'Add New Student'}</DialogTitle></DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Full Name</Label>
                <Input required value={form.fullName} onChange={e => setForm(f => ({ ...f, fullName: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label>Email</Label>
                <Input required type="email" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label>Phone</Label>
                <Input required value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label>Total Fees (INR)</Label>
                <Input required type="number" value={form.totalFees} onChange={e => setForm(f => ({ ...f, totalFees: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label>Course</Label>
                <Select value={form.course} onValueChange={v => setForm(f => ({ ...f, course: v }))}>
                  <SelectTrigger><SelectValue placeholder="Select course" /></SelectTrigger>
                  <SelectContent>{courses.map(c => <SelectItem key={c._id} value={c._id}>{c.title}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Batch</Label>
                <Select value={form.batch} onValueChange={v => setForm(f => ({ ...f, batch: v }))}>
                  <SelectTrigger><SelectValue placeholder="Select batch" /></SelectTrigger>
                  <SelectContent>{batches.map(b => <SelectItem key={b._id} value={b._id}>{b.title}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              {!editing && (
                <div className="space-y-2 col-span-2">
                  <Label>Temporary Password</Label>
                  <Input required value={form.temporaryPassword} onChange={e => setForm(f => ({ ...f, temporaryPassword: e.target.value }))} />
                </div>
              )}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={createMutation.isPending || updateMutation.isPending}>
                {editing ? 'Update Student' : 'Create Student'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
