import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Save, Award } from 'lucide-react';
import { useRole } from '@/context/RoleContext';
import { api, extractErrorMessage } from '@/services/api';
import { useToast } from '@/components/shared/Toast';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '@/components/shared/Common';
import { Button, Card, Input, Label, Select } from '@/components/ui/Primitives';

export function StudentMarksPage() {
  const { persona } = useRole();
  const studentProfileId = persona?.profileId || 'stu-1';

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['student-marks', studentProfileId],
    queryFn: async () => (await api.get(`/marks?studentProfileId=${studentProfileId}`)).data.data,
  });

  if (isLoading) return <LoadingState message="Loading marks..." />;
  if (error) return <ErrorState message={extractErrorMessage(error)} onRetry={refetch} />;

  const records = data || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Marks & Assessments"
        description="View your internal and semester examination scores by subject."
      />
      {records.length === 0 ? (
        <EmptyState title="No marks published yet" />
      ) : (
        <Card className="p-5">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="py-2.5 pr-4 font-semibold">Examination</th>
                  <th className="py-2.5 pr-4 font-semibold">Subject</th>
                  <th className="py-2.5 pr-4 font-semibold">Score</th>
                  <th className="py-2.5 pr-4 font-semibold">Grade</th>
                  <th className="py-2.5 font-semibold">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {records.map((m: any) => (
                  <tr key={m.id}>
                    <td className="py-3 pr-4 font-medium text-slate-800">{m.examination?.name}</td>
                    <td className="py-3 pr-4">
                      <span className="font-bold text-navy-900">{m.subject?.code}</span>{' '}
                      <span className="text-slate-600">— {m.subject?.name}</span>
                    </td>
                    <td className="py-3 pr-4 font-bold text-slate-900">
                      {m.marksObtained} / {m.maxMarks}
                    </td>
                    <td className="py-3 pr-4">
                      <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700 border border-emerald-200">
                        {m.grade || '—'}
                      </span>
                    </td>
                    <td className="py-3 text-xs text-slate-500">{m.remarks || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}

export function TeacherMarksPage() {
  const { persona } = useRole();
  const teacherProfileId = persona?.profileId || 'tch-1';
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const [subjectId, setSubjectId] = useState('');
  const [examinationId, setExaminationId] = useState('exam-mid1');
  const [scores, setScores] = useState<Record<string, { marksObtained: string; remarks: string }>>({});

  const teacherQuery = useQuery({
    queryKey: ['teacher-dashboard', teacherProfileId],
    queryFn: async () => (await api.get(`/teachers/${teacherProfileId}/dashboard`)).data.data,
  });

  const examsQuery = useQuery({
    queryKey: ['exams'],
    queryFn: async () => (await api.get('/exams')).data.data,
  });

  const studentsQuery = useQuery({
    queryKey: ['students'],
    queryFn: async () => (await api.get('/students')).data.data,
  });

  const assignments = teacherQuery.data?.teacher?.assignments || [];
  const activeSubjectId = subjectId || assignments[0]?.subjectId || '';
  const exams = examsQuery.data || [];
  const activeExam = exams.find((e: any) => e.id === examinationId) || exams[0];

  const marksQuery = useQuery({
    queryKey: ['marks-sheet', activeSubjectId, examinationId],
    queryFn: async () =>
      (await api.get(`/marks?subjectId=${activeSubjectId}&examinationId=${examinationId}`)).data.data,
    enabled: Boolean(activeSubjectId && examinationId),
  });

  useEffect(() => {
    const map: Record<string, { marksObtained: string; remarks: string }> = {};
    (marksQuery.data || []).forEach((m: any) => {
      map[m.studentProfileId] = {
        marksObtained: String(m.marksObtained),
        remarks: m.remarks || '',
      };
    });
    setScores(map);
  }, [marksQuery.data]);

  const maxMarksVal = Number(activeExam?.maxMarks);
  const hasValidExamMax = Number.isFinite(maxMarksVal) && maxMarksVal > 0;

  const getRowError = (raw?: string): string | null => {
    if (raw === undefined || raw.trim() === '') return null;
    const n = Number(raw);
    if (!Number.isFinite(n)) return 'Must be a valid number';
    if (n < 0) return 'Cannot be negative';
    if (hasValidExamMax && n > maxMarksVal) return `Cannot exceed ${maxMarksVal}`;
    return null;
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!hasValidExamMax) throw new Error('Selected examination has no valid maximum marks configuration.');
      const students = studentsQuery.data || [];
      const filled = students.filter((s: any) => scores[s.id]?.marksObtained !== undefined && scores[s.id]?.marksObtained.trim() !== '');
      if (!filled.length) throw new Error('Enter marks for at least one student.');
      for (const s of filled) {
        const err = getRowError(scores[s.id]?.marksObtained);
        if (err) throw new Error(`${s.user?.fullName || s.studentId}: ${err}.`);
      }
      const entries = filled.map((s: any) => ({
        studentProfileId: s.id,
        marksObtained: Number(scores[s.id].marksObtained.trim()),
        maxMarks: maxMarksVal,
        remarks: scores[s.id].remarks || '',
      }));
      return (
        await api.post('/marks/bulk', {
          teacherProfileId,
          examinationId,
          subjectId: activeSubjectId,
          entries,
        })
      ).data;
    },
    onSuccess: (res) => {
      notify(res.message || 'Marks saved!', 'success');
      queryClient.invalidateQueries({ queryKey: ['marks-sheet'] });
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  if (teacherQuery.isLoading || examsQuery.isLoading || studentsQuery.isLoading) {
    return <LoadingState message="Loading marks management..." />;
  }

  const students = (studentsQuery.data || []).filter((s: any) => s.departmentId === teacherQuery.data?.teacher?.departmentId);
  const anyRowInvalid = students.some((s: any) => Boolean(getRowError(scores[s.id]?.marksObtained)));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Marks Updation"
        description="Teachers can update marks strictly for their assigned classes and subjects."
        actions={
          <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending || marksQuery.isFetching || anyRowInvalid || !hasValidExamMax}>
            <Save className="h-4 w-4" /> Save Marks Sheet
          </Button>
        }
      />

      <Card className="p-5">
        <div className="mb-5 grid gap-3 sm:grid-cols-2">
          <div>
            <Label>Assigned Subject</Label>
            <Select value={activeSubjectId} onChange={(e) => setSubjectId(e.target.value)}>
              {assignments.map((a: any) => (
                <option key={a.id} value={a.subjectId}>
                  {a.subject?.code} — {a.subject?.name} (Sec {a.section?.name})
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Examination / Assessment</Label>
            <Select value={examinationId} onChange={(e) => setExaminationId(e.target.value)}>
              {exams.map((ex: any) => (
                <option key={ex.id} value={ex.id}>
                  {ex.name} (Max {ex.maxMarks})
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-2 pr-4 font-semibold">Student</th>
                <th className="py-2 pr-4 font-semibold">Marks (/{hasValidExamMax ? maxMarksVal : '—'})</th>
                <th className="py-2 font-semibold">Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {students.map((st: any) => {
                const rowErr = getRowError(scores[st.id]?.marksObtained);
                return (
                <tr key={st.id}>
                  <td className="py-3 pr-4">
                    <p className="font-bold text-slate-900">{st.user?.fullName}</p>
                    <p className="text-[11px] text-slate-500">{st.studentId}</p>
                  </td>
                  <td className="py-3 pr-4 w-44">
                    <Input
                      type="number"
                      min={0}
                      max={hasValidExamMax ? maxMarksVal : undefined}
                      step="any"
                      disabled={marksQuery.isFetching}
                      value={scores[st.id]?.marksObtained ?? ''}
                      onChange={(e) =>
                        setScores((prev) => ({
                          ...prev,
                          [st.id]: { marksObtained: e.target.value, remarks: prev[st.id]?.remarks || '' },
                        }))
                      }
                      className={rowErr ? 'border-rose-400' : ''}
                      placeholder="0"
                    />
                    {rowErr && <p className="mt-0.5 text-[10px] font-semibold text-rose-600">{rowErr}</p>}
                  </td>
                  <td className="py-3">
                    <Input
                      disabled={marksQuery.isFetching}
                      value={scores[st.id]?.remarks ?? ''}
                      onChange={(e) =>
                        setScores((prev) => ({
                          ...prev,
                          [st.id]: { marksObtained: prev[st.id]?.marksObtained || '', remarks: e.target.value },
                        }))
                      }
                      placeholder="Optional remark"
                    />
                  </td>
                </tr>
              );})}
            </tbody>
          </table>
        </div>
        <div className="mt-4 flex items-center gap-2 rounded-lg bg-navy-50 px-3 py-2 text-xs text-navy-800">
          <Award className="h-4 w-4 shrink-0" />
          Grades are automatically computed on the backend when marks are saved.
        </div>
      </Card>
    </div>
  );
}
