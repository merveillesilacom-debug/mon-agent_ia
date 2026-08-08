const navItems = document.querySelectorAll('.nav-item');
const sections = ['dashboard', 'chat', 'mails', 'finances'];

navItems.forEach(function(item, index) {
  item.addEventListener('click', function() {
    navItems.forEach(function(el) { el.classList.remove('active'); });
    sections.forEach(function(id) { document.getElementById(id).classList.remove('active'); });
    item.classList.add('active');
    document.getElementById(sections[index]).classList.add('active');
  });
});

document.getElementById('dashboard').classList.add('active');

// ---- CHAT ----
const chatSection = document.getElementById('chat');
chatSection.innerHTML = `
  <h1>Chat 💬</h1>
  <div id="messages" style="margin:20px 0; min-height:200px;"></div>
  <input type="text" id="input-chat" placeholder="Posez une question..." 
    style="width:70%; padding:10px; font-size:14px; border-radius:8px; border:1px solid #ccc;" />
  <button id="btn-envoyer" 
    style="padding:10px 20px; margin-left:10px; background:#4fc3f7; border:none; border-radius:8px; cursor:pointer; font-size:14px;">
    Envoyer
  </button>
`;

document.getElementById('btn-envoyer').addEventListener('click', async function() {
  const input = document.getElementById('input-chat');
  const messages = document.getElementById('messages');
  const question = input.value.trim();
  if (!question) return;
  messages.innerHTML += `<p><strong>Vous :</strong> ${question}</p>`;
  input.value = '';
  const reponse = await fetch('https://mon-agent-ia-zl1e.onrender.com/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: question })
  });
  const data = await reponse.json();
  messages.innerHTML += `<p><strong>Agent :</strong> ${data.reponse}</p>`;
});

// ---- MAILS ----
const mailsSection = document.getElementById('mails');
mailsSection.innerHTML = `
  <h1>Mails 📧</h1>
  <button id="btn-gmail" style="
    margin-bottom:16px; padding:10px 20px; background:#4285F4;
    color:white; border:none; border-radius:8px; cursor:pointer; font-size:14px;">
    🔗 Connecter Gmail
  </button>
  <p id="mail-status">Cliquez sur "Connecter Gmail" si vos mails ne s'affichent pas.</p>
  <div id="mail-liste"></div>
`;

document.getElementById('btn-gmail').addEventListener('click', function() {
  window.open('https://mon-agent-ia-zl1e.onrender.com/auth/gmail', '_blank');
  setTimeout(chargerMails, 5000);
});

async function chargerMails() {
  try {
    const reponse = await fetch('https://mon-agent-ia-zl1e.onrender.com/mails');
    const mails = await reponse.json();
    const liste = document.getElementById('mail-liste');
    const status = document.getElementById('mail-status');
    status.textContent = '';
    mails.forEach(function(mail) {
      const carte = document.createElement('div');
      carte.style.cssText = `
        background:white; border:1px solid #e0e0e0;
        border-radius:8px; padding:12px 16px; margin-bottom:8px; cursor:pointer;
      `;
      carte.innerHTML = `
        <div style="font-weight:bold; color:#1a1a2e;">${mail.from}</div>
        <div style="color:#333; margin:4px 0;">${mail.subject}</div>
        <div style="font-size:12px; color:#999;">${mail.date}</div>
      `;
      liste.appendChild(carte);
    });
  } catch (erreur) {
    document.getElementById('mail-status').textContent = 'Erreur de chargement des mails.';
  }
}

navItems[2].addEventListener('click', chargerMails);

// ---- FINANCES ----
const financesSection = document.getElementById('finances');
financesSection.innerHTML = `
  <h1>Finances 📊</h1>
  <div id="stats-finances" style="display:flex; gap:16px; margin:16px 0;"></div>
  <div id="tableau-finances"></div>
  <button id="btn-excel" style="
    margin-top:16px; padding:10px 20px; background:#1a1a2e;
    color:white; border:none; border-radius:8px; cursor:pointer; font-size:14px;">
    📥 Télécharger rapport Excel
  </button>
  <button id="btn-compte-rendu" style="
    margin-top:16px; margin-left:10px; padding:10px 20px; background:#4fc3f7;
    color:#1a1a2e; border:none; border-radius:8px; cursor:pointer; font-size:14px;">
    🤖 Compte rendu Mistral
  </button>
  <div id="compte-rendu-resultat" style="
    margin-top:20px; padding:16px; background:#f0f4f8; border-radius:8px;
    display:none; white-space:pre-wrap; font-size:13px; line-height:1.6;">
  </div>
`;

async function chargerFinances() {
  try {
    const reponse = await fetch('https://mon-agent-ia-zl1e.onrender.com/finances/test');
    const data = await reponse.json();

    const parCategorie = {};
    data.depenses.forEach(function(d) {
      if (!parCategorie[d.categorie]) parCategorie[d.categorie] = 0;
      parCategorie[d.categorie] += parseFloat(d.montant);
    });

    const abonnements = data.depenses.filter(d => d.type === 'Abonnement');
    const factures = data.depenses.filter(d => d.type === 'Facture');
    const totalAbo = abonnements.reduce((s, d) => s + parseFloat(d.montant), 0);
    const totalFac = factures.reduce((s, d) => s + parseFloat(d.montant), 0);

    document.getElementById('stats-finances').innerHTML = `
      <div style="background:#f0f4f8; padding:16px; border-radius:8px; flex:1;">
        <div style="font-size:12px; color:#666;">Total dépenses</div>
        <div style="font-size:24px; font-weight:bold; color:#c0392b;">-€${data.total}</div>
      </div>
      <div style="background:#f0f4f8; padding:16px; border-radius:8px; flex:1;">
        <div style="font-size:12px; color:#666;">Abonnements</div>
        <div style="font-size:24px; font-weight:bold; color:#1a1a2e;">€${totalAbo.toFixed(2)}</div>
      </div>
      <div style="background:#f0f4f8; padding:16px; border-radius:8px; flex:1;">
        <div style="font-size:12px; color:#666;">Factures</div>
        <div style="font-size:24px; font-weight:bold; color:#1a1a2e;">€${totalFac.toFixed(2)}</div>
      </div>
    `;

    const maxMontant = Math.max(...Object.values(parCategorie));
    let barres = `<div style="margin:16px 0;">
      <div style="font-weight:bold; color:#1a1a2e; margin-bottom:10px;">Par catégorie :</div>`;

    Object.entries(parCategorie).forEach(function([cat, montant]) {
      const pourcentage = (montant / maxMontant) * 100;
      barres += `
        <div style="margin-bottom:8px;">
          <div style="display:flex; justify-content:space-between; font-size:13px; margin-bottom:3px;">
            <span>${cat}</span>
            <span style="color:#c0392b;">-€${montant.toFixed(2)}</span>
          </div>
          <div style="background:#e0e0e0; border-radius:4px; height:8px;">
            <div style="background:#4fc3f7; width:${pourcentage}%; height:8px; border-radius:4px;"></div>
          </div>
        </div>
      `;
    });
    barres += `</div>`;

    let tableau = `
      <table style="width:100%; border-collapse:collapse; font-size:13px; margin-top:16px;">
        <thead>
          <tr style="background:#1a1a2e; color:white;">
            <th style="padding:10px; text-align:left;">Catégorie</th>
            <th style="padding:10px; text-align:left;">Expéditeurs</th>
            <th style="padding:10px; text-align:right;">Total</th>
          </tr>
        </thead>
        <tbody>
    `;

    Object.entries(parCategorie).forEach(function([cat, montant], index) {
      const expediteurs = data.depenses
        .filter(d => d.categorie === cat)
        .map(d => d.from)
        .join(', ');
      const bg = index % 2 === 0 ? '#ffffff' : '#f9f9f9';
      tableau += `
        <tr style="background:${bg}; border-bottom:1px solid #eee;">
          <td style="padding:10px; font-weight:bold;">${cat}</td>
          <td style="padding:10px; color:#555;">${expediteurs}</td>
          <td style="padding:10px; text-align:right; color:#c0392b; font-weight:bold;">-€${montant.toFixed(2)}</td>
        </tr>
      `;
    });

    tableau += `
        <tr style="background:#f0f4f8; font-weight:bold;">
          <td style="padding:10px;" colspan="2">TOTAL</td>
          <td style="padding:10px; text-align:right; color:#c0392b;">-€${data.total}</td>
        </tr>
      </tbody></table>
    `;

    document.getElementById('tableau-finances').innerHTML = barres + tableau;

    document.getElementById('btn-excel').addEventListener('click', function() {
      window.location.href = 'https://mon-agent-ia-zl1e.onrender.com/excel/test';
    });

    document.getElementById('btn-compte-rendu').addEventListener('click', async function() {
      const div = document.getElementById('compte-rendu-resultat');
      div.style.display = 'block';
      div.textContent = '⏳ Mistral analyse vos dépenses...';
      const reponse = await fetch('https://mon-agent-ia-zl1e.onrender.com/compte-rendu');
      const data = await reponse.json();
      div.textContent = data.compteRendu;
    });

  } catch (erreur) {
    console.log('Erreur finances :', erreur);
  }
}

navItems[3].addEventListener('click', chargerFinances);