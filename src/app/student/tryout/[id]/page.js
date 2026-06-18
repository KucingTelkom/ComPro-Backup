'use client';

import { useState, useEffect, useCallback, useRef, use } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { Clock, ChevronLeft, ChevronRight, CheckCircle, AlertCircle, ArrowLeft } from 'lucide-react';
import { createClient } from '@/lib/supabase/browser-client';

const STORAGE_KEY = (id) => `tryout_answers_${id}`;

export default function TryoutEnginePage({ params, searchParams }) {
  const { id } = use(params);
  const searchParamsResolved = use(searchParams);
  const retake = searchParamsResolved?.retake === 'true';
  const router = useRouter();
  const { user } = useAuth();

  const [tryout, setTryout] = useState(null);
  const [student, setStudent] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [attempt, setAttempt] = useState(null);
  const [loading, setLoading] = useState(true);

  const [answers, setAnswers] = useState(() => {
    if (typeof window === 'undefined') return {};
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY(id)) || '{}'); } catch { return {}; }
  });
  const [currentIdx, setCurrentIdx] = useState(0);
  const [timeLeft, setTimeLeft] = useState(0);
  const [submitted, setSubmitted] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Store attempt start_time and duration in refs so timer can recalculate
  const attemptStartRef = useRef(null);
  const durationSecondsRef = useRef(0);
  const isInsertingRef = useRef(false);

  useEffect(() => {
    if (!user) return;
    const fetchData = async () => {
      const supabase = createClient();
      
      const { data: studentData } = await supabase
        .from('students')
        .select('*')
        .eq('user_id', user.id)
        .single();
        
      if (studentData) {
        setStudent(studentData);
        
        // Fetch tryout data (without nested join to avoid PostgREST cache issues)
        const { data: tData } = await supabase
          .from('tryouts')
          .select('*')
          .eq('id', id)
          .single();
          
        if (tData) {
          setTryout(tData);

          // Step 1: Fetch exam_questions separately (avoids nested join RLS/cache issues)
          const { data: examQs } = await supabase
            .from('exam_questions')
            .select('order_num, question_id')
            .eq('tryout_id', Number(id))
            .order('order_num');

          console.log('[DEBUG] examQs:', examQs);

          // Step 2: Fetch actual question details using the IDs
          if (examQs && examQs.length > 0) {
            const qIds = examQs.map(eq => eq.question_id);
            const { data: qData } = await supabase
              .from('questions')
              .select('*')
              .in('id', qIds);

            console.log('[DEBUG] qData:', qData);

            if (qData) {
              const qMap = {};
              qData.forEach(q => { qMap[q.id] = q; });
              const sortedQs = examQs
                .sort((a, b) => a.order_num - b.order_num)
                .map(eq => qMap[eq.question_id])
                .filter(Boolean);
              setQuestions(sortedQs);
            }
          }
          
          // Helper to create a new attempt, guarded against concurrent execution
          const createNewAttempt = async (studentId, tryoutId, durationSecs) => {
            if (isInsertingRef.current) return;
            isInsertingRef.current = true;
            
            const { data: newAttempt } = await supabase
              .from('tryout_attempts')
              .insert({
                student_id: studentId,
                tryout_id: tryoutId,
                status: 'ongoing'
              })
              .select()
              .single();
            
            if (newAttempt) {
              setAttempt(newAttempt);
              attemptStartRef.current = new Date(newAttempt.start_time).getTime();
              setTimeLeft(durationSecs);
            }
            isInsertingRef.current = false;
          };

          // Check for existing attempts (order by start_time desc to get the most recent)
          const { data: attempts } = await supabase
            .from('tryout_attempts')
            .select('*')
            .eq('student_id', studentData.id)
            .eq('tryout_id', tData.id)
            .order('start_time', { ascending: false });
            
          const durationSecs = tData.duration_minutes * 60;
          durationSecondsRef.current = durationSecs;

          if (attempts && attempts.length > 0) {
            const mostRecent = attempts[0];
            // If the most recent is completed, and we are not requesting a retake, redirect to result
            if (mostRecent.status === 'completed' && !retake) {
              router.replace(`/student/tryout/${id}/result`);
              return;
            }
            
            if (mostRecent.status === 'ongoing') {
              // Resume the ongoing attempt
              setAttempt(mostRecent);
              attemptStartRef.current = new Date(mostRecent.start_time).getTime();
              const elapsed = Math.floor((Date.now() - attemptStartRef.current) / 1000);
              setTimeLeft(Math.max(0, durationSecs - elapsed));
            } else {
              // The most recent was completed, but retake is true: create a new attempt
              await createNewAttempt(studentData.id, tData.id, durationSecs);
            }
          } else {
            // No attempts exist at all: create a new attempt
            await createNewAttempt(studentData.id, tData.id, durationSecs);
          }
        }
      }
      setLoading(false);
    };
    fetchData();
  }, [user, id, router, retake]);

  // Auto-save answers
  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem(STORAGE_KEY(id), JSON.stringify(answers));
    }
  }, [answers, id]);

  // Use a ref so the timer effect doesn't need handleSubmit in its deps
  const handleSubmitRef = useRef(null);

  // Timer — uses real clock so switching tabs doesn't break it
  useEffect(() => {
    if (submitted || !tryout || !attempt) return;

    const attemptStart = new Date(attempt.start_time).getTime();
    const durationSecs = tryout.duration_minutes * 60;

    const calcRemaining = () => {
      const elapsed = Math.floor((Date.now() - attemptStart) / 1000);
      return Math.max(0, durationSecs - elapsed);
    };

    const tick = () => {
      const remaining = calcRemaining();
      setTimeLeft(remaining);
      if (remaining <= 0) {
        clearInterval(intervalId);
        handleSubmitRef.current?.();
      }
    };

    // Immediately sync on mount / tab return
    tick();
    const intervalId = setInterval(tick, 1000);

    // Recalculate when user comes back to this tab
    const onVisibility = () => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [submitted, tryout, attempt]);

  // Warn before leaving
  useEffect(() => {
    const handler = (e) => { if (!submitted) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [submitted]);

  const handleSubmit = useCallback(async () => {
    if (submitted || isSubmitting || !student || !attempt) return;
    setIsSubmitting(true);
    // Keep ref in sync
    handleSubmitRef.current = null; // prevent double-call from timer
    
    const supabase = createClient();
    
    let correct = 0;
    const dbAnswers = questions.map(q => {
      const selected = answers[q.id] || '';
      const is_correct = (!q.tipe_soal || q.tipe_soal === 'pilgan') 
        ? selected === q.correct_answer 
        : selected.trim().toLowerCase() === (q.correct_answer || '').trim().toLowerCase();
        
      if (is_correct && (!q.tipe_soal || q.tipe_soal !== 'esai')) correct++;
      
      return {
        attempt_id: attempt.id,
        question_id: q.id,
        student_answer: selected,
        is_correct
      };
    });
    
    // Calculate score (safeguard against division by zero if questions.length is 0)
    const score = questions.length > 0 ? Math.round((correct / questions.length) * 100) : 0;
    
    // Insert answers
    if (dbAnswers.length > 0) {
      await supabase.from('student_answers').insert(dbAnswers);
    }
    
    // Update attempt
    await supabase.from('tryout_attempts').update({
      end_time: new Date().toISOString(),
      score,
      status: 'completed'
    }).eq('id', attempt.id);

    localStorage.removeItem(STORAGE_KEY(id));
    setSubmitted(true);
    router.replace(`/student/tryout/${id}/result`);
  }, [submitted, isSubmitting, answers, questions, student, attempt, id, router]);

  // Keep the ref always pointing to latest handleSubmit
  useEffect(() => {
    handleSubmitRef.current = handleSubmit;
  }, [handleSubmit]);

  const formatTime = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  const answeredCount = Object.keys(answers).length;
  const optionLabels = ['A', 'B', 'C', 'D'];
  const currentQ = questions[currentIdx];
  const isUrgent = timeLeft < 300;

  if (loading) return <div style={{ padding: 'var(--space-10)', textAlign: 'center' }}>Memuat tryout...</div>;

  if (!tryout) return (
    <div style={{ textAlign: 'center', padding: 'var(--space-10)' }}>
      <h2>Tryout tidak ditemukan</h2>
      <button className="btn btn-primary" onClick={() => router.push('/student/tryout')} style={{ marginTop: 'var(--space-4)' }}>
        <ArrowLeft size={16} /> Kembali
      </button>
    </div>
  );

  return (
    <div className="animate-fadeIn">
      {/* Header */}
      <div className="dashboard-header" style={{ marginBottom: 'var(--space-4)' }}>
        <div>
          <h1 style={{ fontSize: 'var(--text-xl)' }}>{tryout.title}</h1>
          <p>{tryout.description || 'Tryout Online La Masia'}</p>
        </div>
        {/* Timer */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: 'var(--space-2)',
          padding: 'var(--space-2) var(--space-4)', borderRadius: 'var(--radius-lg)',
          background: isUrgent ? 'rgba(239,68,68,0.08)' : 'var(--cream-50)',
          border: `2px solid ${isUrgent ? 'rgba(239,68,68,0.3)' : 'var(--cream-200)'}`,
          fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: 'var(--text-xl)',
          color: isUrgent ? '#dc2626' : 'var(--neutral-800)',
        }}>
          <Clock size={20} style={{ color: isUrgent ? '#dc2626' : 'var(--primary)' }} />
          {formatTime(timeLeft)}
        </div>
      </div>

      {/* Progress bar */}
      <div className="card" style={{ padding: 'var(--space-3) var(--space-4)', marginBottom: 'var(--space-4)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
          <span style={{ fontSize: 'var(--text-sm)', fontWeight: 600 }}>Soal {currentIdx + 1} dari {questions.length}</span>
          <span style={{ fontSize: 'var(--text-sm)', color: 'var(--neutral-500)' }}>{answeredCount}/{questions.length} dijawab</span>
        </div>
        <div style={{ width: '100%', height: 6, background: 'var(--cream-200)', borderRadius: 3, overflow: 'hidden' }}>
          <div style={{ width: `${(answeredCount / questions.length) * 100}%`, height: '100%', background: 'var(--primary)', borderRadius: 3, transition: 'width 0.3s' }} />
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 280px', gap: 'var(--space-4)', alignItems: 'start' }}>
        {/* Question */}
        <div>
          {currentQ && (
            <div className="card" style={{ padding: 'var(--space-6)' }}>
              <div style={{ fontWeight: 700, fontSize: 'var(--text-sm)', color: 'var(--primary)', marginBottom: 'var(--space-3)' }}>
                Soal {currentIdx + 1}
              </div>
              {currentQ.imageUrl && <img src={currentQ.imageUrl} alt="" style={{ maxWidth: '100%', borderRadius: 'var(--radius-md)', marginBottom: 'var(--space-4)', border: '1px solid var(--cream-200)' }} />}
              {currentQ.audioUrl && <audio controls src={currentQ.audioUrl} style={{ width: '100%', marginBottom: 'var(--space-4)' }} />}
              <p style={{ fontWeight: 600, fontSize: 'var(--text-base)', lineHeight: 1.7, marginBottom: 'var(--space-5)', color: 'var(--neutral-800)' }}>
                {currentQ.question_text || currentQ.text}
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                {(!currentQ.tipe_soal || currentQ.tipe_soal === 'pilgan') ? (
                  ['A', 'B', 'C', 'D', 'E'].map((letter, idx) => {
                    const optText = currentQ[`option_${letter.toLowerCase()}`];
                    if (!optText) return null;
                    const isSelected = answers[currentQ.id] === letter;
                    return (
                      <button key={letter} type="button" onClick={() => setAnswers(prev => ({ ...prev, [currentQ.id]: letter }))}
                        style={{
                          display: 'flex', alignItems: 'center', gap: 'var(--space-3)',
                          padding: 'var(--space-3) var(--space-4)', borderRadius: 'var(--radius-md)',
                          border: `2px solid ${isSelected ? 'var(--primary)' : 'var(--cream-200)'}`,
                          background: isSelected ? 'rgba(139,115,85,0.06)' : 'white',
                          cursor: 'pointer', textAlign: 'left', transition: 'all 0.15s',
                          fontWeight: isSelected ? 600 : 400, color: 'var(--neutral-700)',
                        }}>
                        <span style={{
                          width: 30, height: 30, borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
                          fontWeight: 700, fontSize: 'var(--text-xs)',
                          background: isSelected ? 'var(--primary)' : 'var(--cream-100)',
                          color: isSelected ? 'white' : 'var(--neutral-600)',
                          transition: 'all 0.15s',
                        }}>{letter}</span>
                        {optText}
                      </button>
                    );
                  })
                ) : (
                  <textarea
                    className="form-input"
                    rows={currentQ.tipe_soal === 'esai' ? 5 : 2}
                    placeholder={`Ketik jawaban ${currentQ.tipe_soal === 'isian' ? 'singkat' : 'esai'} Anda di sini...`}
                    value={answers[currentQ.id] || ''}
                    onChange={(e) => setAnswers(prev => ({ ...prev, [currentQ.id]: e.target.value }))}
                    style={{ resize: 'vertical' }}
                  />
                )}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 'var(--space-5)' }}>
                <button className="btn btn-secondary btn-sm" onClick={() => setCurrentIdx(i => Math.max(0, i - 1))} disabled={currentIdx === 0}>
                  <ChevronLeft size={16} /> Sebelumnya
                </button>
                {currentIdx < questions.length - 1 ? (
                  <button className="btn btn-primary btn-sm" onClick={() => setCurrentIdx(i => Math.min(questions.length - 1, i + 1))}>
                    Selanjutnya <ChevronRight size={16} />
                  </button>
                ) : (
                  <button className="btn btn-primary btn-sm" onClick={() => setShowConfirm(true)}>
                    <CheckCircle size={16} /> Selesai
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Navigator */}
        <div className="card" style={{ padding: 'var(--space-4)', position: 'sticky', top: 'var(--space-4)' }}>
          <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)', marginBottom: 'var(--space-3)', color: 'var(--neutral-700)' }}>Navigasi Soal</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-1)', marginBottom: 'var(--space-4)' }}>
            {questions.map((q, i) => {
              const isAnswered = answers[q.id] !== undefined;
              const isCurrent = i === currentIdx;
              return (
                <button key={q.id} onClick={() => setCurrentIdx(i)} style={{
                  width: 34, height: 34, borderRadius: 'var(--radius-sm)',
                  border: `2px solid ${isCurrent ? 'var(--primary)' : 'transparent'}`,
                  background: isAnswered ? 'var(--primary)' : 'var(--cream-100)',
                  color: isAnswered ? 'white' : 'var(--neutral-600)',
                  fontWeight: 700, fontSize: 'var(--text-xs)', cursor: 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  transition: 'all 0.15s',
                }}>{i + 1}</button>
              );
            })}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 'var(--text-xs)', color: 'var(--neutral-500)', marginBottom: 'var(--space-4)' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><span style={{ width: 14, height: 14, background: 'var(--primary)', borderRadius: 2, display: 'inline-block' }} /> Sudah dijawab</span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><span style={{ width: 14, height: 14, background: 'var(--cream-100)', borderRadius: 2, display: 'inline-block', border: '1px solid var(--cream-200)' }} /> Belum dijawab</span>
          </div>
          <button className="btn btn-primary w-full" onClick={() => setShowConfirm(true)}>
            <CheckCircle size={16} /> Submit Jawaban
          </button>
        </div>
      </div>

      {/* Confirm Modal */}
      {showConfirm && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 'var(--space-4)' }}>
          <div className="card" style={{ padding: 'var(--space-6)', maxWidth: 400, width: '100%', textAlign: 'center' }}>
            <AlertCircle size={48} style={{ color: answeredCount < questions.length ? '#eab308' : '#22c55e', marginBottom: 'var(--space-4)', display: 'block', margin: '0 auto var(--space-4)' }} />
            <h3 style={{ marginBottom: 'var(--space-2)' }}>Submit Jawaban?</h3>
            {answeredCount < questions.length ? (
              <p style={{ color: 'var(--neutral-600)', marginBottom: 'var(--space-5)', fontSize: 'var(--text-sm)' }}>
                Masih ada <strong>{questions.length - answeredCount} soal</strong> yang belum dijawab. Yakin ingin submit?
              </p>
            ) : (
              <p style={{ color: 'var(--neutral-600)', marginBottom: 'var(--space-5)', fontSize: 'var(--text-sm)' }}>
                Semua soal sudah dijawab. Yakin ingin submit dan melihat hasil?
              </p>
            )}
            <div style={{ display: 'flex', gap: 'var(--space-3)' }}>
              <button className="btn btn-secondary" style={{ flex: 1 }} onClick={() => setShowConfirm(false)} disabled={isSubmitting}>Kembali</button>
              <button className="btn btn-primary" style={{ flex: 1 }} onClick={handleSubmit} disabled={isSubmitting}>
                {isSubmitting ? 'Memproses...' : 'Ya, Submit'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
