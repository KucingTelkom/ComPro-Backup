'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '@/lib/auth';
import { formatDate } from '@/lib/data';
import { ClipboardList, Clock, BookOpen, CheckCircle, Lock, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/browser-client';

export default function StudentTryoutPage() {
  const { user } = useAuth();
  const [student, setStudent] = useState(null);
  const [availableTryouts, setAvailableTryouts] = useState([]);
  const [tryoutAttempts, setTryoutAttempts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;

    const fetchTryouts = async () => {
      const supabase = createClient();
      
      const { data: studentData } = await supabase
        .from('students')
        .select('*')
        .eq('user_id', user.id)
        .single();
        
      if (studentData) {
        setStudent(studentData);
        
        const { data: toData } = await supabase
          .from('tryouts')
          .select('*, exam_questions(count)')
          .eq('program_id', studentData.program_id)
          .order('id', { ascending: false });
          
        if (toData) setAvailableTryouts(toData.map(t => ({
          ...t,
          questionCount: t.exam_questions?.[0]?.count || 0
        })));

        const { data: attemptData } = await supabase
          .from('tryout_attempts')
          .select('*')
          .eq('student_id', studentData.id)
          .order('start_time', { ascending: false });

        if (attemptData) setTryoutAttempts(attemptData);
      }
      setLoading(false);
    };

    fetchTryouts();
  }, [user]);

  const getResult = (tryoutId) => {
    const attempts = tryoutAttempts.filter(r => r.tryout_id === tryoutId);
    if (attempts.length === 0) return null;
    const completed = attempts.find(r => r.status === 'completed');
    if (completed) return completed;
    return attempts[0];
  };

  const isOpen = (t) => {
    const now = new Date();
    const start = t.start_time ? new Date(t.start_time) : new Date(0);
    const end = t.end_time ? new Date(t.end_time) : new Date(8640000000000000);
    return start <= now && now <= end;
  };

  if (loading) {
    return <div style={{ padding: 'var(--space-8)', textAlign: 'center' }}>Memuat tryout...</div>;
  }

  return (
    <div className="animate-fadeIn">
      <div className="dashboard-header">
        <div>
          <h1 style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
            <ClipboardList size={24} style={{ color: 'var(--primary)' }} /> Tryout Online
          </h1>
          <p>Uji kemampuan kamu dengan tryout yang sudah disiapkan sesuai jenjang dan kelasmu</p>
        </div>
      </div>

      {/* Badge jenjang (Tidak perlu jika sudah by program) */}
      <div style={{ marginBottom: 'var(--space-4)', display: 'flex', gap: 'var(--space-2)', alignItems: 'center' }}>
        <span style={{ fontSize: 'var(--text-sm)', color: 'var(--neutral-500)' }}>Menampilkan tryout untuk program Anda</span>
      </div>

      {availableTryouts.length === 0 ? (
        <div className="card" style={{ padding: 'var(--space-10)', textAlign: 'center', color: 'var(--neutral-400)' }}>
          <ClipboardList size={48} style={{ marginBottom: 'var(--space-4)', opacity: 0.4 }} />
          <h3>Belum Ada Tryout</h3>
          <p style={{ fontSize: 'var(--text-sm)' }}>Tryout untuk jenjang dan kelasmu belum tersedia. Pantau terus ya!</p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          {availableTryouts.map(t => {
            const result = getResult(t.id);
            const open = isOpen(t);
            return (
              <div key={t.id} className="card" style={{
                padding: 'var(--space-5)',
                border: result ? '2px solid rgba(34,197,94,0.3)' : open ? '1px solid var(--cream-200)' : '1px solid var(--cream-100)',
                opacity: open ? 1 : 0.6,
              }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 'var(--space-4)', flexWrap: 'wrap' }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', marginBottom: 'var(--space-2)', flexWrap: 'wrap' }}>
                      {result?.status === 'completed' && <span style={{ background: 'rgba(34,197,94,0.1)', color: '#16a34a', padding: '3px 10px', borderRadius: '999px', fontSize: 'var(--text-xs)', fontWeight: 700 }}>✓ Selesai</span>}
                      {result?.status === 'ongoing' && <span style={{ background: 'rgba(234,179,8,0.1)', color: '#ca8a04', padding: '3px 10px', borderRadius: '999px', fontSize: 'var(--text-xs)', fontWeight: 700 }}>Sedang Dikerjakan</span>}
                      {!open && !result && <span style={{ background: 'rgba(239,68,68,0.1)', color: '#dc2626', padding: '3px 10px', borderRadius: '999px', fontSize: 'var(--text-xs)', fontWeight: 700 }}>Tutup</span>}
                    </div>
                    <h3 style={{ fontFamily: 'var(--font-sans)', fontSize: 'var(--text-lg)', marginBottom: 'var(--space-2)' }}>{t.title}</h3>
                    <div style={{ display: 'flex', gap: 'var(--space-4)', fontSize: 'var(--text-sm)', color: 'var(--neutral-500)', flexWrap: 'wrap' }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><BookOpen size={14} /> {t.questionCount || 0} soal</span>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><Clock size={14} /> {t.duration_minutes} menit</span>
                      {t.end_time && <span>Tutup: {formatDate(t.end_time)}</span>}
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 'var(--space-2)' }}>
                    {result?.status === 'completed' ? (
                      <>
                        <div style={{ fontSize: '2rem', fontWeight: 800, color: result.score >= 80 ? '#22c55e' : result.score >= 60 ? '#eab308' : '#ef4444', lineHeight: 1 }}>
                          {Math.round(result.score || 0)}<span style={{ fontSize: '0.9rem', fontWeight: 400, color: 'var(--neutral-400)' }}>/100</span>
                        </div>
                        <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                          <Link href={`/student/tryout/${t.id}/result`} className="btn btn-secondary btn-sm" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                            Lihat Hasil <ChevronRight size={14} />
                          </Link>
                          {open && (
                            <Link href={`/student/tryout/${t.id}?retake=true`} className="btn btn-primary btn-sm" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                              Coba Lagi
                            </Link>
                          )}
                        </div>
                      </>
                    ) : open ? (
                      <Link href={`/student/tryout/${t.id}`} className="btn btn-primary">
                        Mulai Tryout <ChevronRight size={16} />
                      </Link>
                    ) : (
                      <span style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--neutral-400)', fontSize: 'var(--text-sm)' }}>
                        <Lock size={16} /> Tidak tersedia
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
