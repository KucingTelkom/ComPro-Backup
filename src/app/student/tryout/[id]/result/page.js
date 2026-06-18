'use client';

import { useState, useEffect, use } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { Award, ArrowLeft, CheckCircle, XCircle, Minus, Clock } from 'lucide-react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/browser-client';

export default function TryoutResultPage({ params }) {
  const { id } = use(params);
  const router = useRouter();
  const { user } = useAuth();

  const [tryout, setTryout] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [result, setResult] = useState(null);
  const [answersMap, setAnswersMap] = useState({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    const fetchResult = async () => {
      const supabase = createClient();

      const { data: studentData } = await supabase
        .from('students')
        .select('*')
        .eq('user_id', user.id)
        .single();

      if (studentData) {
        // Step 1: Fetch tryout data (tanpa nested join)
        const { data: tData } = await supabase
          .from('tryouts')
          .select('*')
          .eq('id', id)
          .single();

        if (tData) {
          setTryout(tData);

          // Step 2: Fetch exam_questions by tryout_id
          const { data: examQs } = await supabase
            .from('exam_questions')
            .select('order_num, question_id')
            .eq('tryout_id', Number(id))
            .order('order_num');

          // Step 3: Fetch question details
          if (examQs && examQs.length > 0) {
            const qIds = examQs.map(eq => eq.question_id);
            const { data: qData } = await supabase
              .from('questions')
              .select('*')
              .in('id', qIds);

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

          // Step 4: Fetch attempts sorted by most recent completed
          const { data: attempts } = await supabase
            .from('tryout_attempts')
            .select('*')
            .eq('student_id', studentData.id)
            .eq('tryout_id', tData.id)
            .eq('status', 'completed')
            .order('start_time', { ascending: false });

          const attemptData = attempts && attempts.length > 0 ? attempts[0] : null;

          if (attemptData) {
            setResult(attemptData);

            // Step 5: Fetch student answers
            const { data: answersData } = await supabase
              .from('student_answers')
              .select('*')
              .eq('attempt_id', attemptData.id);

            const amap = {};
            if (answersData) {
              answersData.forEach(a => {
                amap[a.question_id] = a;
              });
            }
            setAnswersMap(amap);
          }
        }
      }
      setLoading(false);
    };

    fetchResult();
  }, [user, id]);


  if (loading) return <div style={{ padding: 'var(--space-10)', textAlign: 'center' }}>Memuat hasil...</div>;


  if (!tryout || !result) {
    return (
      <div className="animate-fadeIn" style={{ textAlign: 'center', padding: 'var(--space-10)' }}>
        <h2>Hasil tidak ditemukan</h2>
        <p style={{ color: 'var(--neutral-500)', marginBottom: 'var(--space-4)' }}>Kamu belum menyelesaikan tryout ini.</p>
        <Link href="/student/tryout" className="btn btn-primary"><ArrowLeft size={16} /> Ke Daftar Tryout</Link>
      </div>
    );
  }

  const timeTakenSeconds = result.start_time && result.end_time
    ? Math.max(0, Math.floor((new Date(result.end_time) - new Date(result.start_time)) / 1000))
    : null;

  const formatDuration = (totalSeconds) => {
    if (totalSeconds === null || totalSeconds === undefined) return null;
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    if (minutes > 0) {
      return `${minutes}m ${seconds}s`;
    }
    return `${seconds}s`;
  };

  const formattedTimeTaken = timeTakenSeconds !== null ? formatDuration(timeTakenSeconds) : null;
  
  const correctCount = Object.values(answersMap).filter(a => a.is_correct).length;
  const wrongCount = Object.values(answersMap).filter(a => !a.is_correct && a.student_answer).length;
  const calculatedScore = questions.length > 0 ? Math.round((correctCount / questions.length) * 100) : (result?.score ?? 0);

  const scoreColor = calculatedScore >= 80 ? '#22c55e' : calculatedScore >= 60 ? '#eab308' : '#ef4444';
  const scoreBg = calculatedScore >= 80 ? 'rgba(34,197,94,0.06)' : calculatedScore >= 60 ? 'rgba(234,179,8,0.06)' : 'rgba(239,68,68,0.06)';
  const scoreLabel = calculatedScore >= 80 ? '🎉 Excellent!' : calculatedScore >= 60 ? '💪 Bagus!' : '📚 Semangat belajar lagi!';

  return (
    <div className="animate-fadeIn">
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', marginBottom: 'var(--space-2)' }}>
        <Link href="/student/tryout" style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 'var(--text-sm)', color: 'var(--neutral-500)', fontWeight: 600 }}>
          <ArrowLeft size={14} /> Kembali ke Tryout
        </Link>
      </div>

      <h1 style={{ marginBottom: 'var(--space-6)' }}>Hasil Tryout</h1>

      {/* Score Card */}
      <div className="card" style={{ padding: 'var(--space-8)', textAlign: 'center', background: scoreBg, border: `2px solid ${scoreColor}30`, marginBottom: 'var(--space-6)' }}>
        <Award size={56} style={{ color: scoreColor, marginBottom: 'var(--space-4)' }} />
        <div style={{ fontSize: '4rem', fontWeight: 800, color: 'var(--neutral-900)', lineHeight: 1 }}>
          {calculatedScore}<span style={{ fontSize: '1.2rem', fontWeight: 400, color: 'var(--neutral-400)' }}>/100</span>
        </div>
        <div style={{ fontSize: 'var(--text-lg)', fontWeight: 600, color: scoreColor, marginTop: 'var(--space-3)', marginBottom: 'var(--space-4)' }}>
          {scoreLabel}
        </div>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 'var(--space-6)', flexWrap: 'wrap' }}>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: '1.5rem', fontWeight: 700, color: '#22c55e' }}>{correctCount}</div>
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--neutral-500)' }}>Benar</div>
          </div>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: '1.5rem', fontWeight: 700, color: '#ef4444' }}>{wrongCount}</div>
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--neutral-500)' }}>Salah</div>
          </div>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--neutral-600)' }}>{questions.length}</div>
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--neutral-500)' }}>Total Soal</div>
          </div>
          {formattedTimeTaken && (
            <div style={{ textAlign: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 4, justifyContent: 'center', fontSize: '1.5rem', fontWeight: 700, color: 'var(--primary)' }}>
                <Clock size={20} /> {formattedTimeTaken}
              </div>
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--neutral-500)' }}>Waktu</div>
            </div>
          )}
        </div>
      </div>

      {/* Review per question */}
      <h3 style={{ fontFamily: 'var(--font-sans)', marginBottom: 'var(--space-4)', color: 'var(--neutral-700)' }}>Pembahasan Jawaban</h3>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
        {questions.map((q, idx) => {
          const ansRecord = answersMap[q.id];
          const isUnanswered = !ansRecord || !ansRecord.student_answer;
          const isCorrect = ansRecord?.is_correct;
          const userAnswer = ansRecord?.student_answer || '';
          
          return (
            <div key={q.id} className="card" style={{
              padding: 'var(--space-4)',
              border: `2px solid ${isUnanswered ? 'var(--cream-200)' : isCorrect ? 'rgba(34,197,94,0.3)' : 'rgba(239,68,68,0.3)'}`,
              background: isUnanswered ? 'white' : isCorrect ? 'rgba(34,197,94,0.02)' : 'rgba(239,68,68,0.02)',
            }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--space-3)' }}>
                <div style={{ width: 28, height: 28, borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: isUnanswered ? 'var(--cream-100)' : isCorrect ? 'rgba(34,197,94,0.15)' : 'rgba(239,68,68,0.15)' }}>
                  {isUnanswered ? <Minus size={14} style={{ color: 'var(--neutral-400)' }} /> : isCorrect ? <CheckCircle size={14} style={{ color: '#22c55e' }} /> : <XCircle size={14} style={{ color: '#ef4444' }} />}
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)', color: 'var(--neutral-800)', marginBottom: 'var(--space-2)', lineHeight: 1.6 }}>
                    {idx + 1}. {q.question_text || q.text}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)', fontSize: 'var(--text-xs)' }}>
                    {!isUnanswered && (
                      <span style={{ color: isCorrect ? '#16a34a' : '#dc2626', fontWeight: 600 }}>
                        Jawaban kamu: {userAnswer} {(!q.tipe_soal || q.tipe_soal === 'pilgan') && q[`option_${userAnswer.toLowerCase()}`] ? `— ${q[`option_${userAnswer.toLowerCase()}`]}` : ''}
                      </span>
                    )}
                    {!isCorrect && q.correct_answer && (
                      <span style={{ color: '#16a34a', fontWeight: 600 }}>
                        {(!q.tipe_soal || q.tipe_soal === 'pilgan') ? '✓ Jawaban benar: ' : '💡 Kunci Jawaban: '}
                        {q.correct_answer} {(!q.tipe_soal || q.tipe_soal === 'pilgan') && q[`option_${q.correct_answer.toLowerCase()}`] ? `— ${q[`option_${q.correct_answer.toLowerCase()}`]}` : ''}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div style={{ display: 'flex', justifyContent: 'center', gap: 'var(--space-4)', marginTop: 'var(--space-8)', flexWrap: 'wrap' }}>
        <Link href={`/student/tryout/${id}?retake=true`} className="btn btn-primary" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          🔄 Ulangi Tryout (Coba Lagi)
        </Link>
        <Link href="/student/tryout" className="btn btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <ArrowLeft size={16} /> Kembali ke Daftar Tryout
        </Link>
      </div>
    </div>
  );
}
