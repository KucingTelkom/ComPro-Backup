import { createClient } from '@supabase/supabase-js';

export async function POST(req) {
  try {
    const formData = await req.formData();
    
    const fullName = formData.get('fullName');
    const email = formData.get('email');
    const phone = formData.get('phone');
    const programId = formData.get('programId');
    const file = formData.get('file');

    const jenjang = formData.get('jenjang');
    const kelasStr = formData.get('kelas');
    const pretestScoreStr = formData.get('pretestScore');
    const pretestStatus = formData.get('pretestStatus') || 'belum';
    const pretestDetailStr = formData.get('pretestDetail');

    if (!fullName || !email || !phone || !programId || !file) {
      return Response.json({ error: 'Lengkapi semua data' }, { status: 400 });
    }

    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.SUPABASE_SERVICE_ROLE_KEY
    );

    // upload file
    const fileName = `${Date.now()}-${file.name.replace(/[^a-zA-Z0-9.-]/g, '')}`;

    const { error: uploadError } = await supabase.storage
      .from('payment')
      .upload(fileName, await file.arrayBuffer(), {
          contentType: file.type,
      });

    if (uploadError) {
      return Response.json({ error: uploadError.message }, { status: 500 });
    }

    const fileUrl = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/payment/${fileName}`;

    let pretestDetail = null;
    try {
      if (pretestDetailStr) {
        pretestDetail = JSON.parse(pretestDetailStr);
      }
    } catch (e) {
      console.error('Error parsing pretestDetail:', e);
    }

    // insert ke database
    const { error } = await supabase.from('registrations').insert({
      full_name: fullName,
      email: email,
      phone: phone,
      program_id: parseInt(programId),
      requested_sessions: formData.get('requestedSessions') ? parseInt(formData.get('requestedSessions')) : null,
      payment_proof_url: fileUrl,
      status: 'pending',
      jenjang: jenjang || null,
      kelas: kelasStr ? parseInt(kelasStr) : null,
      pretest_score: pretestScoreStr !== '' && pretestScoreStr !== null ? parseInt(pretestScoreStr) : null,
      pretest_status: pretestStatus,
      pretest_detail: pretestDetail,
    });

    if (error) {
      return Response.json({ error: error.message }, { status: 500 });
    }

    return Response.json({ message: 'Berhasil mendaftar' });
  } catch (error) {
    return Response.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
