import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Save, Award, Pencil, CheckCircle2, X, Search } from 'lucide-react';
import { useRole } from '@/context/RoleContext';
import { api, extractErrorMessage } from '@/services/api';
import { useToast } from '@/components/shared/Toast';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '@/components/shared/Common';
import { Button, Card, Input, Label, Select } from '@/components/ui/Primitives';

function computeFinalGrade(totalOutOf100: number): string {
  if (totalOutOf100 >= 90) return 'Ex';
  if (totalOutOf100 >= 80) return 'A';
  if (totalOutOf100 >= 70) return 'B';
  if (totalOutOf100 >= 60) return 'C';
  if (totalOutOf100 >= 50) return 'D';
  if (totalOutOf100 >= 40) return 'E';
  return 'F';
}

function summarizeSubjectMarks(records: any[]) {
  const byExam: Record<string, number> = {};
  records.forEach((m) => {
    byExam[m.examinationId] = Number(m.marksObtained);
  });

  const mid1 = byExam['exam-mid1'];
  const mid2 = byExam['exam-mid2'];
  const mid3 = byExam['exam-mid3'];
  const endSem = byExam['exam-end'];

  const hasAllMids = mid1 !== undefined && mid2 !== undefined && mid3 !== undefined;
  const hasEndSem = endSem !== undefined;
  const isComplete = hasAllMids && hasEndSem;

  let bestTwoMids: number | null = null;
  let totalOutOf100: number | null = null;
  let grade: string | null = null;

  if (hasAllMids) {
    const sortedMids = [mid1, mid2, mid3].sort((a, b) => b - a);
    bestTwoMids = sortedMids[0] + sortedMids[1];
  }
  if (isComplete && bestTwoMids !== null) {
    totalOutOf100 = bestTwoMids + endSem;
    grade = computeFinalGrade(totalOutOf100);
  }

  return { mid1, mid2, mid3, endSem, bestTwoMids, totalOutOf100, grade, isComplete };
}

function GradeBadge({ grade }: { grade: string | null }) {
  if (!grade) {
    return (
      <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-500">
        Pending
      </span>
    );
  }
  const isFail = grade === 'F';
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold border ${
        isFail
          ? 'bg-red-50 text-red-700 border-red-200'
          : 'bg-emerald-50 text-emerald-700 border-emerald-200'
      }`}
    >
      {grade}
    </span>
  );
}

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

  const subjectMap: Record<string, { subject: any; records: any[] }> = {};
  records.forEach((m: any) => {
    if (!subjectMap[m.subjectId]) {
      subjectMap[m.subjectId] = { subject: m.subject, records: [] };
    }
    subjectMap[m.subjectId].records.push(m);
  });
  const subjectSummaries = Object.values(subjectMap).map(({ subject, records: subRecords }) => ({
    subject,
    ...summarizeSubjectMarks(subRecords),
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Marks & Assessments"
        description="View your mid-semester and end-semester scores. Final grades (Ex to F, out of 100) appear once all 3 mids and the end-semester exam are entered."
      />
      {records.length === 0 ? (
        <EmptyState title="No marks published yet" />
      ) : (
        <>
          <Card className="p-5">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900">
              <Award className="h-4 w-4 text-navy-700" /> Final Subject Grades (Out of 100)
            </h2>
            <p className="mb-4 text-xs text-slate-500">
              Calculated from the best 2 of 3 Mid-Semester Exams (40) + End-Semester Exam (60).
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs text-slate-500">
                  <tr>
                    <th className="py-2.5 pr-4 font-semibold">Subject</th>
                    <th className="py-2.5 pr-3 font-semibold">Mid 1 (/20)</th>
                    <th className="py-2.5 pr-3 font-semibold">Mid 2 (/20)</th>
                    <th className="py-2.5 pr-3 font-semibold">Mid 3 (/20)</th>
                    <th className="py-2.5 pr-3 font-semibold">Best 2 Mids (/40)</th>
                    <th className="py-2.5 pr-3 font-semibold">End Sem (/60)</th>
                    <th className="py-2.5 pr-3 font-semibold">Total (/100)</th>
                    <th className="py-2.5 font-semibold">Grade</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {subjectSummaries.map((row) => (
                    <tr key={row.subject?.id}>
                      <td className="py-3 pr-4">
                        <span className="font-bold text-navy-900">{row.subject?.code}</span>{' '}
                        <span className="text-slate-600">— {row.subject?.name}</span>
                      </td>
                      <td className="py-3 pr-3 text-slate-700">{row.mid1 ?? '—'}</td>
                      <td className="py-3 pr-3 text-slate-700">{row.mid2 ?? '—'}</td>
                      <td className="py-3 pr-3 text-slate-700">{row.mid3 ?? '—'}</td>
                      <td className="py-3 pr-3 font-medium text-slate-800">{row.bestTwoMids ?? '—'}</td>
                      <td className="py-3 pr-3 text-slate-700">{row.endSem ?? '—'}</td>
                      <td className="py-3 pr-3 font-bold text-slate-900">
                        {row.isComplete ? `${row.totalOutOf100} / 100` : 'Pending'}
                      </td>
                      <td className="py-3">
                        <GradeBadge grade={row.grade} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card className="p-5">
            <h2 className="mb-3 text-sm font-bold text-slate-900">Individual Examination Marks</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs text-slate-500">
                  <tr>
                    <th className="py-2.5 pr-4 font-semibold">Examination</th>
                    <th className="py-2.5 pr-4 font-semibold">Subject</th>
                    <th className="py-2.5 pr-4 font-semibold">Score</th>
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
                      <td className="py-3 text-xs text-slate-500">{m.remarks || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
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
  const [studentSearch, setStudentSearch] = useState('');
  const [scores, setScores] = useState<Record<string, { marksObtained: string; remarks: string }>>({});
  const [editingRows, setEditingRows] = useState<Record<string, boolean>>({});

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

  const subjectAllMarksQuery = useQuery({
    queryKey: ['marks-sheet-subject-all', activeSubjectId],
    queryFn: async () =>
      (await api.get(`/marks?subjectId=${activeSubjectId}`)).data.data,
    enabled: Boolean(activeSubjectId),
  });

  const savedByStudent: Record<string, any> = {};
  (marksQuery.data || []).forEach((m: any) => {
    savedByStudent[m.studentProfileId] = m;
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
    setEditingRows({});
  }, [marksQuery.data, activeSubjectId, examinationId]);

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
    mutationFn: async (targetStudentId?: string) => {
      if (!hasValidExamMax) throw new Error('Selected examination has no valid maximum marks configuration.');
      const allStudents = studentsQuery.data || [];
      const targetStudents = targetStudentId
        ? allStudents.filter((s: any) => s.id === targetStudentId)
        : allStudents;
      const filled = targetStudents.filter((s: any) => scores[s.id]?.marksObtained !== undefined && scores[s.id]?.marksObtained.trim() !== '');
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
    onSuccess: (res, targetStudentId) => {
      notify(res.message || 'Marks saved!', 'success');
      if (targetStudentId) {
        setEditingRows((prev) => ({ ...prev, [targetStudentId]: false }));
      } else {
        setEditingRows({});
      }
      queryClient.invalidateQueries({ queryKey: ['marks-sheet'] });
      queryClient.invalidateQueries({ queryKey: ['marks-sheet-subject-all'] });
      queryClient.invalidateQueries({ queryKey: ['student-marks'] });
      queryClient.invalidateQueries({ queryKey: ['admin-all-marks'] });
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  if (teacherQuery.isLoading || examsQuery.isLoading || studentsQuery.isLoading) {
    return <LoadingState message="Loading marks management..." />;
  }

  const students = (studentsQuery.data || []).filter((s: any) => s.departmentId === teacherQuery.data?.teacher?.departmentId);
  const searchQuery = studentSearch.trim().toLowerCase();
  const filteredStudents = searchQuery
    ? students.filter(
        (s: any) =>
          (s.user?.fullName || '').toLowerCase().includes(searchQuery) ||
          (s.studentId || '').toLowerCase().includes(searchQuery)
      )
    : students;
  const anyRowInvalid = students.some((s: any) => Boolean(getRowError(scores[s.id]?.marksObtained)));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Marks Updation"
        description="Teachers can update marks strictly for their assigned classes and subjects."
        actions={
          <Button onClick={() => saveMutation.mutate(undefined)} disabled={saveMutation.isPending || marksQuery.isFetching || anyRowInvalid || !hasValidExamMax}>
            <Save className="h-4 w-4" /> Save Marks Sheet
          </Button>
        }
      />

      <Card className="p-5">
        <div className="mb-5 grid gap-3 sm:grid-cols-3">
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
          <div>
            <Label>Search Student</Label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <Input
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                placeholder="Name or Roll / ID (e.g. CS23B001)"
                className="pl-8 pr-8"
              />
              {studentSearch && (
                <button
                  type="button"
                  onClick={() => setStudentSearch('')}
                  aria-label="Clear student search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
        {searchQuery && (
          <p className="mb-3 text-xs text-slate-500">
            Showing {filteredStudents.length} of {students.length} student(s) matching “{studentSearch.trim()}”.
          </p>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-2 pr-4 font-semibold">Student</th>
                <th className="py-2 pr-4 font-semibold">Marks (/{hasValidExamMax ? maxMarksVal : '—'})</th>
                <th className="py-2 pr-4 font-semibold">Remarks</th>
                <th className="py-2 text-right font-semibold">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-xs text-slate-500">
                    No students found matching “{studentSearch.trim()}”.
                  </td>
                </tr>
              ) : (
                filteredStudents.map((st: any) => {
                  const saved = savedByStudent[st.id];
                  const isEditing = !saved || Boolean(editingRows[st.id]);
                  const rowErr = getRowError(scores[st.id]?.marksObtained);
                  return (
                    <tr key={st.id}>
                      <td className="py-3 pr-4">
                        <p className="font-bold text-slate-900">{st.user?.fullName}</p>
                        <p className="text-[11px] text-slate-500">{st.studentId}</p>
                      </td>
                      <td className="py-3 pr-4 w-44">
                        {isEditing ? (
                          <div>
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
                              placeholder={`0 - ${hasValidExamMax ? maxMarksVal : '20'}`}
                            />
                            {rowErr && <p className="mt-0.5 text-[10px] font-semibold text-rose-600">{rowErr}</p>}
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-900">
                              {saved.marksObtained} / {saved.maxMarks}
                            </span>
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 border border-emerald-200">
                              <CheckCircle2 className="h-3 w-3" /> Saved
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="py-3 pr-4">
                        {isEditing ? (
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
                        ) : (
                          <span className="text-slate-600">{saved.remarks || '—'}</span>
                        )}
                      </td>
                      <td className="py-3 text-right">
                        {isEditing ? (
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              size="sm"
                              disabled={
                                saveMutation.isPending ||
                                marksQuery.isFetching ||
                                Boolean(rowErr) ||
                                scores[st.id]?.marksObtained === undefined ||
                                scores[st.id]?.marksObtained.trim() === ''
                              }
                              onClick={() => saveMutation.mutate(st.id)}
                            >
                              <Save className="h-3.5 w-3.5" /> {saved ? 'Save Update' : 'Save'}
                            </Button>
                            {saved && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setScores((prev) => ({
                                    ...prev,
                                    [st.id]: {
                                      marksObtained: String(saved.marksObtained),
                                      remarks: saved.remarks || '',
                                    },
                                  }));
                                  setEditingRows((prev) => ({ ...prev, [st.id]: false }));
                                }}
                              >
                                <X className="h-3.5 w-3.5" /> Cancel
                              </Button>
                            )}
                          </div>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setEditingRows((prev) => ({ ...prev, [st.id]: true }))}
                          >
                            <Pencil className="h-3.5 w-3.5" /> Update
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <div className="mt-4 flex items-center gap-2 rounded-lg bg-navy-50 px-3 py-2 text-xs text-navy-800">
          <Award className="h-4 w-4 shrink-0" />
          Final grades (Ex to F, out of 100) are calculated from the best 2 of 3 Mid-Semester Exams (40) + End-Semester Exam (60) once all 4 exams are entered.
        </div>
      </Card>

      <Card className="p-5">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900">
          <Award className="h-4 w-4 text-navy-700" /> Subject Final Grade Summary (Out of 100)
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-2 pr-3 font-semibold">Student</th>
                <th className="py-2 pr-3 font-semibold">Mid 1 (/20)</th>
                <th className="py-2 pr-3 font-semibold">Mid 2 (/20)</th>
                <th className="py-2 pr-3 font-semibold">Mid 3 (/20)</th>
                <th className="py-2 pr-3 font-semibold">Best 2 Mids (/40)</th>
                <th className="py-2 pr-3 font-semibold">End Sem (/60)</th>
                <th className="py-2 pr-3 font-semibold">Total (/100)</th>
                <th className="py-2 font-semibold">Grade</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-xs text-slate-500">
                    No students found matching “{studentSearch.trim()}”.
                  </td>
                </tr>
              ) : (
                filteredStudents.map((st: any) => {
                  const stRecords = (subjectAllMarksQuery.data || []).filter(
                    (m: any) => m.studentProfileId === st.id
                  );
                  const summary = summarizeSubjectMarks(stRecords);
                  return (
                    <tr key={st.id}>
                      <td className="py-2.5 pr-3">
                        <p className="font-bold text-slate-900">{st.user?.fullName}</p>
                        <p className="text-[11px] text-slate-500">{st.studentId}</p>
                      </td>
                      <td className="py-2.5 pr-3 text-slate-700">{summary.mid1 ?? '—'}</td>
                      <td className="py-2.5 pr-3 text-slate-700">{summary.mid2 ?? '—'}</td>
                      <td className="py-2.5 pr-3 text-slate-700">{summary.mid3 ?? '—'}</td>
                      <td className="py-2.5 pr-3 font-medium text-slate-800">{summary.bestTwoMids ?? '—'}</td>
                      <td className="py-2.5 pr-3 text-slate-700">{summary.endSem ?? '—'}</td>
                      <td className="py-2.5 pr-3 font-bold text-slate-900">
                        {summary.isComplete ? `${summary.totalOutOf100} / 100` : 'Pending'}
                      </td>
                      <td className="py-2.5">
                        <GradeBadge grade={summary.grade} />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
