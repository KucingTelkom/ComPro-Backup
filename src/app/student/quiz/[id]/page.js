'use client';

import { useState, useEffect, use } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { createClient } from '@/lib/supabase/browser-client';
import {
  Brain, ArrowLeft, CheckCircle, Clock, AlertCircle, Award,
  ChevronLeft, ChevronRight
} from 'lucide-react';

export default function StudentQuizPage({ params }) {
  const { id } = use(params);
  const router = useRouter();
  const { user } = useAuth();
  const materialId = Number(id);

  const [material, setMaterial] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [score, setScore] = useState(null);
  const [currentPage, setCurrentPage] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    const fetchQuiz = async () => {
      const supabase = createClient();
      
      // Step 1: Fetch material data
      const { data: mData } = await supabase
        .from('materials')
        .select('*')
        .eq('id', materialId)
        .single();
        
      if (mData) {
        setMaterial(mData);

        // Step 2: Fetch exam_questions by material_id (bukan nested join)
        const { data: examQs } = await supabase
          .from('exam_questions')
          .select('order_num, question_id')
          .eq('material_id', materialId)
          .order('order_num');

        if (examQs && examQs.length > 0) {
          const qIds = examQs.map(eq => eq.question_id);

          // Step 3: Fetch question details by IDs
          const { data: qData } = await supabase
            .from('questions')
            .select('*')
            .in('id', qIds);

          if (qData) {
            const qMap = {};
            qData.forEach(q => { qMap[q.id] = q; });
            const sortedQuestions = examQs
              .sort((a, b) => a.order_num - b.order_num)
              .map(eq => qMap[eq.question_id])
              .filter(Boolean);
            setQuestions(sortedQuestions);
          }
        }
      }
      setLoading(false);
    };
    fetchQuiz();
  }, [user, materialId]);

  const questionsPerPage = 5;
  const totalPages = Math.ceil(questions.length / questionsPerPage);
  const pageQuestions = questions.slice(
    currentPage * questionsPerPage,
    (currentPage + 1) * questionsPerPage
  );

  const handleAnswer = (questionId, value) => {
    if (submitted) return;
    setAnswers(prev => ({ ...prev, [questionId]: value }));
  };

  const handleSubmit = () => {
    let correct = 0;
    questions.forEach(q => {
      const selected = answers[q.id] || '';
      const isCorrect = (!q.tipe_soal || q.tipe_soal === 'pilgan') 
        ? selected === q.correct_answer 
        : selected.trim().toLowerCase() === (q.correct_answer || '').trim().toLowerCase();
        
      if (isCorrect && (!q.tipe_soal || q.tipe_soal !== 'esai')) correct++;
    });
    
    const finalScore = Math.round((correct / questions.length) * 100);
    setScore(finalScore);
    setSubmitted(true);
    setCurrentPage(0);
  };

  const allAnswered = questions.length > 0 && Object.keys(answers).length === questions.length;
  const answeredCount = Object.keys(answers).length;
  const optionLabels = ['A', 'B', 'C', 'D', 'E'];

  if (loading) {
    return <div style={{ padding: 'var(--space-10)', textAlign: 'center' }}>Memuat kuis...</div>;
  }

  if (!material) {
    return (
      <div className="animate-fadeIn" style={{ textAlign: 'center', padding: 'var(--space-10)' }}>
        <h2>Kuis Tidak Ditemukan</h2>
        <p style={{ color: 'var(--neutral-500)' }}>Materi kuis yang Anda cari tidak tersedia.</p>
        <button className="btn btn-primary" onClick={() => router.back()} style={{ marginTop: 'var(--space-4)' }}>
          <ArrowLeft size={16} /> Kembali
        </button>
      </div>
    );
  }

  return (
    <div className="animate-fadeIn">
      {/* Header */}
      <div className="dashboard-header">
        <div>
          <button
            onClick={() => router.push('/student/materials')}
            style={{
              background: 'none', border: 'none', cursor: 'pointer',
              display: 'flex', alignItems: 'center', gap: 4,
              color: 'var(--primary)', fontSize: 'var(--text-sm)', fontWeight: 600,
              padding: 0, marginBottom: 'var(--space-2)',
            }}
          >
            <ArrowLeft size={14} /> Kembali ke Materi
          </button>
          <h1 style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
            <Brain size={24} style={{ color: 'var(--primary)' }} />
            {material.title}
          </h1>
          <p>{questions.length} soal kuis</p>
        </div>
      </div>

      {/* Progress bar */}
      <div className="card" style={{ padding: 'var(--space-4)', marginBottom: 'var(--space-6)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 'var(--space-2)' }}>
          <span style={{ fontSize: 'var(--text-sm)', fontWeight: 600 }}>
            {submitted ? 'Kuis Selesai' : 'Progress Pengerjaan'}
          </span>
          <span style={{ fontSize: 'var(--text-sm)', color: 'var(--neutral-500)' }}>
            {answeredCount}/{questions.length} terjawab
          </span>
        </div>
        <div style={{
          width: '100%', height: 8, background: 'var(--cream-200)', borderRadius: 4, overflow: 'hidden',
        }}>
          <div style={{
            width: `${questions.length > 0 ? (answeredCount / questions.length) * 100 : 0}%`,
            height: '100%',
            background: submitted ? '#22c55e' : 'var(--primary)',
            borderRadius: 4, transition: 'width 0.5s ease',
          }} />
        </div>
      </div>

      {/* Score display (after submit) */}
      {submitted && score !== null && (
        <div className="card" style={{
          padding: 'var(--space-6)',
          marginBottom: 'var(--space-6)',
          textAlign: 'center',
          background: score >= 70 ? 'rgba(34,197,94,0.04)' : score >= 40 ? 'rgba(234,179,8,0.04)' : 'rgba(239,68,68,0.04)',
          border: `2px solid ${score >= 70 ? 'rgba(34,197,94,0.2)' : score >= 40 ? 'rgba(234,179,8,0.2)' : 'rgba(239,68,68,0.2)'}`,
        }}>
          <Award size={48} style={{
            color: score >= 70 ? '#22c55e' : score >= 40 ? '#eab308' : '#ef4444',
            marginBottom: 'var(--space-3)',
          }} />
          <div style={{ fontSize: '3rem', fontWeight: 800, color: 'var(--neutral-800)' }}>
            {score}<span style={{ fontSize: '1.2rem', fontWeight: 400, color: 'var(--neutral-500)' }}>/100</span>
          </div>
          <div style={{
            marginTop: 'var(--space-3)', padding: 'var(--space-3)',
            borderRadius: 'var(--radius-md)',
            background: score >= 70 ? 'rgba(34,197,94,0.08)' : score >= 40 ? 'rgba(234,179,8,0.08)' : 'rgba(239,68,68,0.08)',
            fontSize: 'var(--text-sm)', fontWeight: 600,
            color: score >= 70 ? '#16a34a' : score >= 40 ? '#ca8a04' : '#dc2626',
            display: 'inline-block',
          }}>
            {score >= 70 ? '🎉 Excellent!' : score >= 40 ? '💪 Bagus, terus tingkatkan!' : '📚 Semangat belajar lagi!'}
          </div>
        </div>
      )}

      {/* Questions */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)', marginBottom: 'var(--space-6)' }}>
        {pageQuestions.map((q, pageIdx) => {
          const globalIdx = currentPage * questionsPerPage + pageIdx;
          const userAnswer = answers[q.id] || '';
          const isAnswered = answers[q.id] !== undefined && String(answers[q.id]).trim() !== '';
          const isCorrect = (!q.tipe_soal || q.tipe_soal === 'pilgan') 
            ? userAnswer === q.correct_answer 
            : userAnswer.trim().toLowerCase() === (q.correct_answer || '').trim().toLowerCase();

          return (
            <div key={q.id} className="card" style={{
              padding: 'var(--space-5)',
              border: submitted
                ? `2px solid ${isCorrect ? 'rgba(34,197,94,0.3)' : 'rgba(239,68,68,0.3)'}`
                : isAnswered
                  ? '2px solid var(--primary)'
                  : '1px solid var(--cream-200)',
              background: submitted
                ? (isCorrect ? 'rgba(34,197,94,0.02)' : 'rgba(239,68,68,0.02)')
                : 'white',
            }}>
              {/* Question text */}
              <div style={{
                display: 'flex', alignItems: 'flex-start', gap: 'var(--space-3)',
                marginBottom: 'var(--space-4)',
              }}>
                <span style={{
                  width: 32, height: 32, borderRadius: 'var(--radius-md)', flexShrink: 0,
                  background: isAnswered ? 'var(--primary)' : 'var(--cream-100)',
                  color: isAnswered ? 'white' : 'var(--neutral-500)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontWeight: 700, fontSize: 'var(--text-sm)',
                }}>
                  {globalIdx + 1}
                </span>
                <div style={{ flex: 1 }}>
                  {q.imageUrl && <img src={q.imageUrl} alt="" style={{ maxWidth: '100%', borderRadius: 'var(--radius-md)', marginBottom: 'var(--space-4)', border: '1px solid var(--cream-200)' }} />}
                  <span style={{ fontWeight: 600, fontSize: 'var(--text-base)', color: 'var(--neutral-800)', lineHeight: 1.6 }}>
                    {q.question_text || q.text}
                  </span>
                  {submitted && (
                    <div style={{
                      marginTop: 'var(--space-2)',
                      fontSize: 'var(--text-xs)',
                      fontWeight: 600,
                      color: isCorrect ? '#16a34a' : '#dc2626',
                    }}>
                      {isCorrect ? '✓ Jawaban benar' : `✗ Jawaban salah — Kunci Jawaban: ${q.correct_answer}`}
                    </div>
                  )}
                </div>
              </div>

              {/* Options */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                {(!q.tipe_soal || q.tipe_soal === 'pilgan') ? (
                  optionLabels.map((letter) => {
                    const optText = q[`option_${letter.toLowerCase()}`];
                    if (!optText) return null;
                    const isSelected = userAnswer === letter;
                    const isCorrectOpt = q.correct_answer === letter;
                    
                    let borderColor = 'var(--cream-200)';
                    let bg = 'white';
                    let textColor = 'var(--neutral-700)';

                    if (submitted) {
                      if (isCorrectOpt) {
                        borderColor = '#22c55e';
                        bg = 'rgba(34,197,94,0.08)';
                        textColor = '#16a34a';
                      } else if (isSelected && !isCorrectOpt) {
                        borderColor = '#ef4444';
                        bg = 'rgba(239,68,68,0.08)';
                        textColor = '#dc2626';
                      }
                    } else if (isSelected) {
                      borderColor = 'var(--primary)';
                      bg = 'rgba(139,115,85,0.06)';
                    }

                    return (
                      <button
                        key={letter}
                        type="button"
                        onClick={() => handleAnswer(q.id, letter)}
                        disabled={submitted}
                        style={{
                          display: 'flex', alignItems: 'center', gap: 'var(--space-3)',
                          padding: 'var(--space-3) var(--space-4)',
                          border: `2px solid ${borderColor}`,
                          borderRadius: 'var(--radius-md)',
                          background: bg,
                          cursor: submitted ? 'default' : 'pointer',
                          textAlign: 'left',
                          transition: 'all 0.15s ease',
                          fontSize: 'var(--text-sm)',
                          color: textColor,
                        }}
                      >
                        <span style={{
                          width: 28, height: 28, borderRadius: '50%', flexShrink: 0,
                          border: `2px solid ${isSelected && !submitted ? 'var(--primary)' : submitted && isCorrectOpt ? '#22c55e' : submitted && isSelected ? '#ef4444' : 'var(--neutral-300)'}`,
                          background: isSelected && !submitted ? 'var(--primary)' : submitted && isCorrectOpt ? '#22c55e' : submitted && isSelected && !isCorrectOpt ? '#ef4444' : 'white',
                          color: (isSelected || (submitted && (isCorrectOpt || isSelected))) ? 'white' : 'var(--neutral-500)',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          fontWeight: 700, fontSize: 'var(--text-xs)',
                          transition: 'all 0.15s ease',
                        }}>
                          {submitted && isCorrectOpt ? '✓' : letter}
                        </span>
                        <span style={{ fontWeight: isSelected || (submitted && isCorrectOpt) ? 600 : 400 }}>
                          {optText}
                        </span>
                      </button>
                    );
                  })
                ) : (
                  <textarea
                    className="form-input"
                    rows={q.tipe_soal === 'esai' ? 5 : 2}
                    placeholder={`Ketik jawaban ${q.tipe_soal === 'isian' ? 'singkat' : 'esai'} Anda di sini...`}
                    value={userAnswer}
                    onChange={(e) => handleAnswer(q.id, e.target.value)}
                    disabled={submitted}
                    style={{ resize: 'vertical' }}
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div style={{
          display: 'flex', justifyContent: 'center', alignItems: 'center',
          gap: 'var(--space-3)', marginBottom: 'var(--space-6)',
        }}>
          <button
            onClick={() => setCurrentPage(p => Math.max(0, p - 1))}
            disabled={currentPage === 0}
            style={{
              padding: '8px 16px', borderRadius: 'var(--radius-md)',
              border: '1px solid var(--cream-200)', background: 'white',
              cursor: currentPage === 0 ? 'not-allowed' : 'pointer',
              opacity: currentPage === 0 ? 0.5 : 1,
              display: 'flex', alignItems: 'center', gap: 4,
              fontSize: 'var(--text-sm)', fontWeight: 600, color: 'var(--neutral-700)',
            }}
          >
            <ChevronLeft size={16} /> Sebelumnya
          </button>
          <span style={{ fontSize: 'var(--text-sm)', color: 'var(--neutral-500)', fontWeight: 600 }}>
            Halaman {currentPage + 1} / {totalPages}
          </span>
          <button
            onClick={() => setCurrentPage(p => Math.min(totalPages - 1, p + 1))}
            disabled={currentPage >= totalPages - 1}
            style={{
              padding: '8px 16px', borderRadius: 'var(--radius-md)',
              border: '1px solid var(--cream-200)', background: 'white',
              cursor: currentPage >= totalPages - 1 ? 'not-allowed' : 'pointer',
              opacity: currentPage >= totalPages - 1 ? 0.5 : 1,
              display: 'flex', alignItems: 'center', gap: 4,
              fontSize: 'var(--text-sm)', fontWeight: 600, color: 'var(--neutral-700)',
            }}
          >
            Selanjutnya <ChevronRight size={16} />
          </button>
        </div>
      )}

      {/* Question navigation dots */}
      <div className="card" style={{ padding: 'var(--space-4)', marginBottom: 'var(--space-6)' }}>
        <div style={{ fontSize: 'var(--text-sm)', fontWeight: 600, marginBottom: 'var(--space-3)', color: 'var(--neutral-700)' }}>
          Navigasi Soal
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
          {questions.map((q, idx) => {
            const isAnswered = answers[q.id] !== undefined && String(answers[q.id]).trim() !== '';
            const isCurrentPage = Math.floor(idx / questionsPerPage) === currentPage;
            const isCorrect = (!q.tipe_soal || q.tipe_soal === 'pilgan') 
              ? answers[q.id] === q.correct_answer 
              : String(answers[q.id] || '').trim().toLowerCase() === (q.correct_answer || '').trim().toLowerCase();
              
            return (
              <button
                key={q.id}
                onClick={() => setCurrentPage(Math.floor(idx / questionsPerPage))}
                style={{
                  width: 32, height: 32, borderRadius: 'var(--radius-sm)',
                  border: `2px solid ${isCurrentPage ? 'var(--primary)' : 'transparent'}`,
                  background: submitted
                    ? (isCorrect ? 'rgba(34,197,94,0.15)' : 'rgba(239,68,68,0.15)')
                    : isAnswered ? 'var(--primary)' : 'var(--cream-100)',
                  color: isAnswered && !submitted ? 'white' : 'var(--neutral-600)',
                  fontSize: 'var(--text-xs)', fontWeight: 600,
                  cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  transition: 'all 0.15s ease',
                }}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>
      </div>

      {/* Submit button */}
      {!submitted && (
        <div style={{ textAlign: 'center', marginBottom: 'var(--space-6)' }}>
          <button
            type="button"
            className="btn btn-primary btn-lg"
            onClick={handleSubmit}
            disabled={!allAnswered}
            style={{
              opacity: allAnswered ? 1 : 0.5,
              cursor: allAnswered ? 'pointer' : 'not-allowed',
              padding: 'var(--space-3) var(--space-8)',
            }}
          >
            <CheckCircle size={18} /> Submit Jawaban
          </button>
          {!allAnswered && (
            <p style={{ fontSize: 'var(--text-xs)', color: 'var(--error)', marginTop: 'var(--space-2)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
              <AlertCircle size={12} /> Jawab semua soal terlebih dahulu ({answeredCount}/{questions.length})
            </p>
          )}
        </div>
      )}

      {/* Back button after submit */}
      {submitted && (
        <div style={{ textAlign: 'center', marginBottom: 'var(--space-6)' }}>
          <button
            className="btn btn-primary"
            onClick={() => router.push('/student/materials')}
          >
            <ArrowLeft size={16} /> Kembali ke Materi
          </button>
        </div>
      )}
    </div>
  );
}
