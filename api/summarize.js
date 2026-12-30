export default async function handler(req, res) {
  // 키는 서버에서만 읽고 브라우저에는 오류의 종류만 전달합니다.
  if (req.method !== 'POST') return res.status(405).json({error:'POST 요청만 가능합니다.'});
  const OPENAI_API_KEY = process.env.OPENAI_API_KEY?.trim();

  if (!OPENAI_API_KEY) {
    return res.status(500).json({ error: 'Vercel에 OPENAI_API_KEY가 없습니다.' });
  }

  // 작품에서 사용하는 세 가지 요청만 허용합니다.
  const { inputText, prompt } = req.body || {};
  const prompts = ['다음 글을 요약해주세요:', '다음 글을 10 글자 내로 요약하세요:', '다음 글을 한 개 단어로 요약하세요. 한 개 단어가 되면 요약을 멈추세요:'];
  if (typeof inputText !== 'string' || !inputText.trim() || !prompts.includes(prompt))
    return res.status(400).json({error:'선택한 글과 요약 방식을 확인해 주세요.'});

  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
        messages: [
          { role: "system", content: prompt },
          { role: "user", content: inputText }
        ],
        max_completion_tokens: 600,
        temperature: 0.7,
      }),
    });

    // 실패 응답에는 choices가 없으므로 성공 여부를 먼저 확인합니다.
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      const code = data?.error?.code;
      const status = response.status;
      console.error('OpenAI', status, code, response.headers.get('x-request-id'));
      const error = code === 'insufficient_quota' ? 'API 잔액과 사용 한도를 확인해 주세요.'
        : code === 'context_length_exceeded' ? '선택한 글을 줄여 주세요.'
        : ({401:'API 키를 확인해 주세요.',403:'API 접근 권한을 확인해 주세요.',
            404:'모델 이름과 사용 권한을 확인해 주세요.',429:'API 요청 한도를 확인해 주세요.'})[status]
          || 'Vercel 함수 로그를 확인해 주세요.';
      return res.status(status).json({error:'OpenAI ' + status + ' · ' + error});
    }
    const result = data?.choices?.[0]?.message?.content;
    if (typeof result !== 'string' || !result.trim())
      return res.status(502).json({error:'요약 결과가 비어 있습니다.'});
    return res.status(200).json({result:result.trim()});
  } catch {
    return res.status(502).json({error:'OpenAI에 연결하지 못했습니다.'});
  }
}
