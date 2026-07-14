const API = 'https://api.anthropic.com/v1/messages';

async function callClaude(system, userContent, maxTokens = 1500) {
  const res = await fetch(API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'claude-sonnet-4-6',
      max_tokens: maxTokens,
      system,
      messages: [{ role: 'user', content: userContent }]
    })
  });
  if (!res.ok) throw new Error('API error ' + res.status);
  const data = await res.json();
  return data.content?.map(b => b.text || '').join('') || '';
}

export async function draftCeaseAndDesist({ senderName, senderAddress, callerNumber, callerCompany, calls, dncRegistered }) {
  const callList = calls.map(c =>
    `- ${new Date(c.date).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })} at ${c.time || 'unknown time'}: ${c.type || 'call'} ${c.description ? '("' + c.description + '")' : ''}`
  ).join('\n');

  const system = `You are a legal document drafting assistant specializing in TCPA (Telephone Consumer Protection Act) cease and desist letters.
Write a formal, firm cease and desist letter. Use proper legal letter formatting with date, addresses, subject line, body paragraphs, and signature block.
Cite TCPA 47 U.S.C. § 227 specifically. Mention the $500-$1,500 per violation penalty. Be professional but firm.
Do NOT use placeholder text like [DATE] — use the actual current date (${new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}).
Return only the letter text, ready to print.`;

  const prompt = `Draft a cease and desist letter with these details:
Sender: ${senderName || 'The Consumer'}
Sender address: ${senderAddress || '[Your Address]'}
Caller phone number: ${callerNumber}
Caller company: ${callerCompany || 'Unknown company (the owner of number ' + callerNumber + ')'}
DNC registered: ${dncRegistered === 'yes' ? 'Yes, sender is registered on the National Do Not Call Registry' : 'Status unknown'}
Calls received:
${callList}`;

  return callClaude(system, prompt, 1500);
}

export async function draftFCCComplaint({ senderName, senderPhone, callerNumber, callerCompany, calls, dncRegistered }) {
  const callSummary = calls.map(c =>
    `${new Date(c.date).toLocaleDateString()} - ${c.type || 'call'}: ${c.description || 'Unwanted call received'}`
  ).join('\n');

  const system = `You are a consumer rights assistant helping someone file an FCC complaint about illegal robocalls.
Write a clear, factual complaint narrative suitable for submission to the FCC Consumer Complaint Center at consumercomplaints.fcc.gov.
Include: description of the problem, specific dates and numbers, impact on the consumer, and what resolution is sought.
Format as a structured complaint with labeled sections. Keep it factual and professional.
Return only the complaint text, ready to copy-paste into the FCC form.`;

  const prompt = `Draft an FCC complaint with these details:
My name: ${senderName || 'Consumer'}
My phone: ${senderPhone || '[Your phone number]'}
Caller number: ${callerNumber}
Caller company: ${callerCompany || 'Unknown'}
DNC status: ${dncRegistered === 'yes' ? 'Registered on DNC list' : 'Unknown'}
Calls:
${callSummary}`;

  return callClaude(system, prompt, 1200);
}

export async function draftCourtFiling({ senderName, senderAddress, callerNumber, callerCompany, calls, dncRegistered, state }) {
  const violations = calls.length;
  const minRecovery = violations * 500;
  const maxRecovery = violations * 1500;

  const callList = calls.map((c, i) =>
    `${i + 1}. On ${new Date(c.date).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}, Defendant called Plaintiff's number (${callerNumber}) via ${c.type || 'telephone'}. ${c.description || ''}`
  ).join('\n');

  const system = `You are a legal document assistant helping a consumer file a pro se TCPA small claims court complaint.
Draft a small claims court complaint that is clear, organized, and follows standard pleading format.
Include: caption/header, parties, jurisdiction statement, factual allegations (numbered), legal claims under TCPA 47 U.S.C. § 227, prayer for relief with specific dollar amounts, and signature block.
Make it suitable for a non-lawyer to file themselves. Keep legal language clear but accurate.
Return only the filing document, formatted and ready to print.`;

  const prompt = `Draft a small claims TCPA complaint:
Plaintiff: ${senderName || '[Your Full Name]'}
Plaintiff address: ${senderAddress || '[Your Address]'}
Defendant: ${callerCompany || 'Unknown Company, owner of telephone number ' + callerNumber}
Defendant phone: ${callerNumber}
State: ${state || 'Unknown'}
DNC registered: ${dncRegistered === 'yes' ? 'Yes' : 'Unknown'}
Number of violations: ${violations}
Recovery sought: $${minRecovery.toLocaleString()} to $${maxRecovery.toLocaleString()}
Specific calls:
${callList}`;

  return callClaude(system, prompt, 2000);
}

export async function draftFTCComplaint({ senderName, senderPhone, callerNumber, callerCompany, calls }) {
  const callSummary = calls.map(c =>
    `${new Date(c.date).toLocaleDateString()} - ${c.type || 'call'}: ${c.description || 'Unwanted call'}`
  ).join('\n');

  const system = `You are a consumer rights assistant helping someone file an FTC complaint about illegal robocalls/telemarketing.
Write a clear complaint narrative for the FTC's ReportFraud.ftc.gov portal.
Cover: what happened, who called, how many times, what they said, financial harm or risk, and what you want done.
Keep it factual, organized, and under 500 words. Return only the complaint text.`;

  const prompt = `Draft an FTC complaint:
My name: ${senderName || 'Consumer'}
My phone: ${senderPhone || 'withheld'}
Caller: ${callerCompany || 'Unknown'} at ${callerNumber}
Incidents:
${callSummary}`;

  return callClaude(system, prompt, 800);
}
