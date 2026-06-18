-- ==========================================
-- SKEMA DATABASE LAMASIA (SUPABASE)
-- ==========================================

-- 1. USERS (Extends Supabase auth.users)
CREATE TABLE public.users (
    id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    phone VARCHAR(20),
    role VARCHAR(50) DEFAULT 'student' CHECK (role IN ('admin', 'student')),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. PROGRAMS (Paket Belajar)
CREATE TABLE public.programs (
    id SERIAL PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    price NUMERIC NOT NULL DEFAULT 0,
    total_sessions INT NOT NULL DEFAULT 0,
    features TEXT[], -- Array of features
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. REGISTRATIONS (Pendaftaran)
CREATE TABLE public.registrations (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    full_name VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL,
    phone VARCHAR(20) NOT NULL,
    program_id INT REFERENCES public.programs(id) ON DELETE CASCADE,
    payment_proof_url TEXT,
    status VARCHAR(50) DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    jenjang VARCHAR(50),
    kelas INT,
    pretest_score INT,
    pretest_status VARCHAR(50) DEFAULT 'belum',
    pretest_detail JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW()
);


-- 4. STUDENTS (Data spesifik siswa aktif)
CREATE TABLE public.students (
    id SERIAL PRIMARY KEY,
    user_id UUID REFERENCES public.users(id) ON DELETE CASCADE UNIQUE,
    program_id INT REFERENCES public.programs(id) ON DELETE SET NULL,
    remaining_sessions INT DEFAULT 0,
    paket_expiry TIMESTAMPTZ,
    joined_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. RENEWALS (Perpanjang Paket)
CREATE TABLE public.renewals (
    id SERIAL PRIMARY KEY,
    student_id INT REFERENCES public.students(id) ON DELETE CASCADE,
    program_id INT REFERENCES public.programs(id) ON DELETE CASCADE,
    payment_proof_url TEXT NOT NULL,
    status VARCHAR(50) DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 6. MATERIALS (Materi Pembelajaran)
-- Mendukung 3 tipe: document (PDF), video (URL), quiz (soal dari bank soal)
CREATE TABLE public.materials (
    id SERIAL PRIMARY KEY,
    program_id INT REFERENCES public.programs(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    file_url TEXT,                         -- NULL untuk tipe quiz/video (link)
    type VARCHAR(50) CHECK (type IN ('document', 'video', 'quiz')),
    is_locked BOOLEAN DEFAULT false,       -- Apakah materi terkunci
    unlock_at TIMESTAMPTZ,                 -- Waktu buka otomatis (jika terkunci)
    start_time TIMESTAMPTZ,               -- Waktu mulai ujian (untuk tipe quiz)
    end_time TIMESTAMPTZ,                 -- Waktu selesai ujian (untuk tipe quiz)
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 6.5 MATERIAL ACCESS (Siapa saja yang bisa akses materi ini)
CREATE TABLE public.material_access (
    id SERIAL PRIMARY KEY,
    material_id INT REFERENCES public.materials(id) ON DELETE CASCADE,
    student_id INT REFERENCES public.students(id) ON DELETE CASCADE,
    UNIQUE(material_id, student_id)
);

-- 7. SCHEDULES (Jadwal Live Class / Sesi)
CREATE TABLE public.schedules (
    id SERIAL PRIMARY KEY,
    program_id INT REFERENCES public.programs(id) ON DELETE CASCADE,
    subject VARCHAR(255) NOT NULL,
    start_time TIMESTAMPTZ NOT NULL,
    end_time TIMESTAMPTZ NOT NULL,
    meeting_link TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 7.5 SCHEDULE ACCESS (Siapa saja siswa yang dijadwalkan)
CREATE TABLE public.schedule_access (
    id SERIAL PRIMARY KEY,
    schedule_id INT REFERENCES public.schedules(id) ON DELETE CASCADE,
    student_id INT REFERENCES public.students(id) ON DELETE CASCADE,
    UNIQUE(schedule_id, student_id)
);

-- 8. FEEDBACKS
CREATE TABLE public.feedbacks (
    id SERIAL PRIMARY KEY,
    student_id INT REFERENCES public.students(id) ON DELETE CASCADE,
    admin_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
    message TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 9. TRYOUTS (Tryout Standalone)
CREATE TABLE public.tryouts (
    id SERIAL PRIMARY KEY,
    program_id INT REFERENCES public.programs(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    jenjang VARCHAR(50),
    kelas INT,
    mata_pelajaran VARCHAR(100),
    is_active BOOLEAN DEFAULT true,
    start_time TIMESTAMPTZ, -- Kapan TO bisa mulai diakses
    end_time TIMESTAMPTZ,   -- Kapan TO ditutup
    duration_minutes INT NOT NULL DEFAULT 120,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 10. QUESTIONS (Bank Soal)
CREATE TABLE public.questions (
    id SERIAL PRIMARY KEY,
    jenjang VARCHAR(50),
    kelas INT,
    mata_pelajaran VARCHAR(100),
    topik VARCHAR(255),
    tingkat_kesulitan VARCHAR(20) DEFAULT 'sedang' CHECK (tingkat_kesulitan IN ('mudah', 'sedang', 'sulit')),
    tipe_soal VARCHAR(50) DEFAULT 'pilgan' CHECK (tipe_soal IN ('pilgan', 'isian', 'esai')),
    question_text TEXT NOT NULL,
    image_url TEXT,
    option_a TEXT,
    option_b TEXT,
    option_c TEXT,
    option_d TEXT,
    option_e TEXT,
    correct_answer TEXT,
    explanation TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 10b. EXAM QUESTIONS (Relasi soal dengan tryout ATAU materi kuis)
-- tryout_id diisi jika soal untuk tryout standalone
-- material_id diisi jika soal untuk materi tipe quiz
-- Tepat satu dari keduanya harus diisi (enforced by aplikasi)
CREATE TABLE public.exam_questions (
    id SERIAL PRIMARY KEY,
    tryout_id INT REFERENCES public.tryouts(id) ON DELETE CASCADE,
    material_id INT REFERENCES public.materials(id) ON DELETE CASCADE,
    question_id INT REFERENCES public.questions(id) ON DELETE CASCADE,
    order_num INT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(tryout_id, question_id),
    UNIQUE(material_id, question_id)
);

-- 11. TRYOUT ATTEMPTS (Hasil pengerjaan siswa — untuk tryout standalone)
CREATE TABLE public.tryout_attempts (
    id SERIAL PRIMARY KEY,
    student_id INT REFERENCES public.students(id) ON DELETE CASCADE,
    tryout_id INT REFERENCES public.tryouts(id) ON DELETE CASCADE,
    start_time TIMESTAMPTZ DEFAULT NOW(),
    end_time TIMESTAMPTZ,
    score NUMERIC,
    status VARCHAR(50) DEFAULT 'ongoing' CHECK (status IN ('ongoing', 'completed'))
);

-- 12. STUDENT ANSWERS (Jawaban Siswa per Soal — untuk tryout standalone)
CREATE TABLE public.student_answers (
    id SERIAL PRIMARY KEY,
    attempt_id INT REFERENCES public.tryout_attempts(id) ON DELETE CASCADE,
    question_id INT REFERENCES public.questions(id) ON DELETE CASCADE,
    student_answer TEXT,
    is_correct BOOLEAN,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(attempt_id, question_id)
);

-- ==========================================
-- MIGRATION: Jalankan ini jika database sudah ada sebelumnya
-- ==========================================
-- ALTER TABLE public.materials ADD COLUMN IF NOT EXISTS is_locked BOOLEAN DEFAULT false;
-- ALTER TABLE public.materials ADD COLUMN IF NOT EXISTS unlock_at TIMESTAMPTZ;
-- ALTER TABLE public.materials ADD COLUMN IF NOT EXISTS start_time TIMESTAMPTZ;
-- ALTER TABLE public.materials ADD COLUMN IF NOT EXISTS end_time TIMESTAMPTZ;
-- ALTER TABLE public.materials ALTER COLUMN file_url DROP NOT NULL;
-- ALTER TABLE public.materials DROP CONSTRAINT IF EXISTS materials_type_check;
-- ALTER TABLE public.materials ADD CONSTRAINT materials_type_check CHECK (type IN ('document', 'video', 'quiz'));
-- ALTER TABLE public.exam_questions ADD COLUMN IF NOT EXISTS material_id INT REFERENCES public.materials(id) ON DELETE CASCADE;
-- ALTER TABLE public.students ADD COLUMN IF NOT EXISTS paket_expiry TIMESTAMPTZ;
-- ALTER TABLE public.registrations ADD COLUMN IF NOT EXISTS jenjang VARCHAR(50);
-- ALTER TABLE public.registrations ADD COLUMN IF NOT EXISTS kelas INT;
-- ALTER TABLE public.registrations ADD COLUMN IF NOT EXISTS pretest_score INT;
-- ALTER TABLE public.registrations ADD COLUMN IF NOT EXISTS pretest_status VARCHAR(50) DEFAULT 'belum';
-- ALTER TABLE public.registrations ADD COLUMN IF NOT EXISTS pretest_detail JSONB;

