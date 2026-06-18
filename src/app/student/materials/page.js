'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '@/lib/auth';
import { useRouter } from 'next/navigation';
import { Lock, LockOpen, FileText, Video, Brain, Download, ExternalLink, BookOpen, Play } from 'lucide-react';
import { createClient } from '@/lib/supabase/browser-client';

const typeIcons = {
  document: FileText,
  video: Video,
  quiz: Brain,
};

const typeLabels = {
  document: 'Dokumen',
  video: 'Video',
  quiz: 'Tryout / Kuis',
};

export default function StudentMaterialsPage() {
  const { user } = useAuth();
  const router = useRouter();

  const [studentMaterials, setStudentMaterials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [student, setStudent] = useState(null);

  useEffect(() => {
    if (!user) return;

    const fetchMaterials = async () => {
      const supabase = createClient();
      
      const { data: studentData } = await supabase
        .from('students')
        .select('*')
        .eq('user_id', user.id)
        .single();
        
      if (studentData) {
        setStudent(studentData);

        // Fetch hanya materi yang diberikan ke siswa ini via material_access
        const { data: accessData } = await supabase
          .from('material_access')
          .select('material_id')
          .eq('student_id', studentData.id);

        const materialIds = accessData ? accessData.map(a => a.material_id) : [];

        const { data: matData } = materialIds.length > 0
          ? await supabase
              .from('materials')
              .select('*')
              .in('id', materialIds)
              .order('id', { ascending: true })
          : { data: [] };
          
        if (matData) {
          const now = new Date();
          const processedMaterials = matData.map(m => {
            if (m.is_locked && m.unlock_at && new Date(m.unlock_at) <= now) {
              return { ...m, is_locked: false };
            }
            return m;
          });
          setStudentMaterials(processedMaterials);
        }
      }
      setLoading(false);
    };

    fetchMaterials();
  }, [user]);

  const unlockedCount = studentMaterials.filter(m => !m.is_locked).length;

  const handleOpenMaterial = (mat) => {
    if (mat.is_locked) return;

    if (mat.type === 'quiz') {
      router.push(`/student/quiz/${mat.id}`);
      return;
    }

    if (mat.file_url) {
      window.open(mat.file_url, '_blank');
    }
  };

  if (loading) {
    return <div style={{ padding: 'var(--space-8)', textAlign: 'center' }}>Memuat materi...</div>;
  }

  return (
    <div className="animate-fadeIn">
      <div className="dashboard-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1>Materi Belajar</h1>
          <p>{unlockedCount} dari {studentMaterials.length} materi tersedia untuk diakses</p>
        </div>
      </div>

      {/* Progress bar */}
      <div className="card" style={{ padding: 'var(--space-4)', marginBottom: 'var(--space-6)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 'var(--space-2)' }}>
          <span style={{ fontSize: 'var(--text-sm)', fontWeight: 600 }}>Progress Materi</span>
          <span style={{ fontSize: 'var(--text-sm)', color: 'var(--neutral-500)' }}>{unlockedCount}/{studentMaterials.length}</span>
        </div>
        <div style={{ 
          width: '100%', height: 8, background: 'var(--cream-200)', borderRadius: 4,
          overflow: 'hidden'
        }}>
          <div style={{
            width: `${studentMaterials.length > 0 ? (unlockedCount / studentMaterials.length) * 100 : 0}%`,
            height: '100%', background: 'var(--primary)', borderRadius: 4,
            transition: 'width 0.5s ease'
          }} />
        </div>
      </div>

      {/* Materials List */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
        {studentMaterials.map((mat) => {
          const Icon = typeIcons[mat.type] || FileText;
          const isInteractiveQuiz = mat.type === 'quiz';
          const isVideoLink = mat.type === 'video';

          return (
            <div key={mat.id} className={`material-card ${mat.is_locked ? 'locked' : ''}`}>
              <div className={`material-icon ${mat.type}`}>
                {mat.is_locked ? <Lock size={20} /> : <LockOpen size={20} />}
              </div>
              <div className="material-info" style={{ flex: 1 }}>
                <h4>{mat.title}</h4>
                <p>
                  {typeLabels[mat.type]}
                </p>
              </div>
              {mat.is_locked ? (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '4px' }}>
                  <span className="badge badge-locked" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Lock size={12} /> Terkunci
                  </span>
                  {mat.lockedReason && (
                    <span style={{ fontSize: '11px', color: 'var(--error)' }}>
                      {mat.lockedReason}
                    </span>
                  )}
                </div>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                  <span className="badge badge-approved">✓ Tersedia</span>
                  <button
                    className="btn btn-primary btn-sm"
                    onClick={() => handleOpenMaterial(mat)}
                  >
                    {isInteractiveQuiz ? (
                      <><Brain size={14} /> Kerjakan</>
                    ) : isVideoLink ? (
                      <><Play size={14} /> Tonton</>
                    ) : (
                      <><Download size={14} /> Unduh</>
                    )}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {studentMaterials.length === 0 && (
        <div className="empty-state">
          <BookOpen size={48} style={{ color: 'var(--neutral-300)' }} />
          <h3>Belum Ada Materi</h3>
          <p>Materi belajar untuk program Anda belum tersedia.</p>
        </div>
      )}
    </div>
  );
}
