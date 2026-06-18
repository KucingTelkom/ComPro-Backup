import { createClient } from '@supabase/supabase-js';

// Fungsi untuk generate password yang lebih mudah (contoh: lamasia123, siswa456)
function generatePassword() {
  const randomNum = Math.floor(100 + Math.random() * 900); // 3 digit angka acak
  return `siswa${randomNum}`;
}

export async function POST(req) {
  try {
    const { id } = await req.json();

    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.SUPABASE_SERVICE_ROLE_KEY
    );

    // Ambil data registrasi
    const { data: reg, error: regError } = await supabase
      .from('registrations')
      .select('*, programs(total_sessions)')
      .eq('id', id)
      .single();

    if (regError || !reg) {
      return Response.json({ error: 'Data registrasi tidak ditemukan' }, { status: 404 });
    }

    if (reg.status === 'approved') {
      return Response.json({ error: 'Pendaftaran ini sudah disetujui sebelumnya' }, { status: 400 });
    }

    // Generate random password
    const generatedPassword = generatePassword();
    let userId;

    // Buat akun di auth.users menggunakan admin API
    const { data: authData, error: authError } = await supabase.auth.admin.createUser({
      email: reg.email,
      password: generatedPassword,
      email_confirm: true,
      user_metadata: { name: reg.full_name }
    });

    if (authError) {
      // Jika email sudah terdaftar, reuse akun auth yang ada
      if (authError.status === 422 || authError.message.includes('already been registered') || authError.code === 'email_exists') {
        // Cari userId dari public.users
        const { data: existingUser } = await supabase
          .from('users')
          .select('id')
          .eq('email', reg.email)
          .maybeSingle();

        userId = existingUser?.id;

        // Jika tidak ada di public.users, cari di auth listUsers
        if (!userId) {
          const { data: listData, error: listError } = await supabase.auth.admin.listUsers();
          if (!listError && listData?.users) {
            const authUser = listData.users.find(u => u.email === reg.email);
            userId = authUser?.id;
          }
        }

        if (!userId) {
          return Response.json({ error: 'Email sudah terdaftar, namun user ID tidak ditemukan' }, { status: 500 });
        }

        // Update password & metadata di auth
        const { error: updateAuthError } = await supabase.auth.admin.updateUserById(userId, {
          password: generatedPassword,
          user_metadata: { name: reg.full_name }
        });

        if (updateAuthError) {
          return Response.json({ error: `Gagal memperbarui password user: ${updateAuthError.message}` }, { status: 500 });
        }
      } else {
        return Response.json({ error: authError.message }, { status: 500 });
      }
    } else {
      userId = authData.user.id;
    }

    // Upsert ke public.users
    const { error: userUpsertError } = await supabase.from('users').upsert({
      id: userId,
      name: reg.full_name,
      email: reg.email,
      phone: reg.phone,
      role: 'student'
    });

    if (userUpsertError) {
      return Response.json({ error: `Gagal menyimpan data user: ${userUpsertError.message}` }, { status: 500 });
    }

    // Masukkan/Upsert ke public.students
    const totalSessions = reg.requested_sessions || reg.programs?.total_sessions || 0;
    
    // Cek apakah data student dengan user_id ini sudah ada
    const { data: existingStudent } = await supabase
      .from('students')
      .select('id')
      .eq('user_id', userId)
      .maybeSingle();

    if (existingStudent) {
      const { error: studentUpdateError } = await supabase
        .from('students')
        .update({
          program_id: reg.program_id,
          remaining_sessions: totalSessions
        })
        .eq('user_id', userId);
      if (studentUpdateError) {
        return Response.json({ error: `Gagal memperbarui data siswa: ${studentUpdateError.message}` }, { status: 500 });
      }
    } else {
      const { error: studentInsertError } = await supabase
        .from('students')
        .insert({
          user_id: userId,
          program_id: reg.program_id,
          remaining_sessions: totalSessions
        });
      if (studentInsertError) {
        return Response.json({ error: `Gagal menyimpan data siswa baru: ${studentInsertError.message}` }, { status: 500 });
      }
    }

    // Update status registrations
    await supabase
      .from('registrations')
      .update({ status: 'approved' })
      .eq('id', id);

    return Response.json({ 
      message: 'Siswa berhasil disetujui dan akun dibuat',
      email: reg.email,
      password: generatedPassword 
    });

  } catch (error) {
    return Response.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
