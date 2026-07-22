const express = require('express');
const cors = require('cors');
require('dotenv').config();

const { Mistral } = require('@mistralai/mistralai');
const { google } = require('googleapis');
const fs = require('fs');

const app = express();
app.use(cors({
  origin: 'https://merveillesilacom-debug.github.io'
}));
app.use(express.json());

// ---- MISTRAL ----
const mistral = new Mistral({
  apiKey: process.env.MISTRAL_API_KEY
});

// ---- GOOGLE OAUTH ----
const oauth2Client = new google.auth.OAuth2(
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_CLIENT_SECRET,
 'https://mon-agent-ia-zl1e.onrender.com/auth/callback'
);

// Charge le token si déjà connecté
if (fs.existsSync('token.json')) {
  const tokens = JSON.parse(fs.readFileSync('token.json'));
  oauth2Client.setCredentials(tokens);
  console.log('Token Gmail chargé !');
}

// Route pour démarrer la connexion Gmail
app.get('/auth/gmail', function(req, res) {
  const url = oauth2Client.generateAuthUrl({
    access_type: 'offline',
    scope: [
      'https://www.googleapis.com/auth/gmail.readonly',
      'https://www.googleapis.com/auth/gmail.modify'
    ]
  });
  res.redirect(url);
});

// Route de callback après connexion Google
app.get('/auth/callback', async function(req, res) {
  const code = req.query.code;
  const { tokens } = await oauth2Client.getToken(code);
  oauth2Client.setCredentials(tokens);
  fs.writeFileSync('token.json', JSON.stringify(tokens));
  res.json({ message: 'Gmail connecté avec succès !' });
});

// Route pour lire les mails
app.get('/mails', async function(req, res) {
  try {
    const gmail = google.gmail({ version: 'v1', auth: oauth2Client });
    const liste = await gmail.users.messages.list({
      userId: 'me',
      maxResults: 25
    });

    const messages = await Promise.all(
      liste.data.messages.map(async function(msg) {
        const detail = await gmail.users.messages.get({
          userId: 'me',
          id: msg.id,
          format: 'metadata',
          metadataHeaders: ['From', 'Subject', 'Date']
        });

        const headers = detail.data.payload.headers;
        const from = headers.find(h => h.name === 'From')?.value || 'Inconnu';
        const subject = headers.find(h => h.name === 'Subject')?.value || 'Sans sujet';
        const date = headers.find(h => h.name === 'Date')?.value || '';

        return { id: msg.id, from, subject, date };
      })
    );

    res.json(messages);
  } catch (erreur) {
    console.log('Erreur Gmail :', erreur.message);
    res.json({ erreur: erreur.message });
  }
});

// ---- FINANCES ----
// Route finances avec données de test et catégories
app.get('/finances/test', async function(req, res) {
  const depensesTest = [
    { from: 'Netflix', subject: 'Votre abonnement mensuel', date: '01/07/2026', montant: '15.99', type: 'Abonnement', categorie: '🎬 Streaming' },
    { from: 'Spotify', subject: 'Reçu de paiement', date: '01/07/2026', montant: '9.99', type: 'Abonnement', categorie: '🎵 Musique' },
    { from: 'EDF', subject: 'Votre facture de juillet', date: '05/07/2026', montant: '87.50', type: 'Facture', categorie: '💡 Énergie' },
    { from: 'Orange', subject: 'Facture téléphone juillet', date: '02/07/2026', montant: '29.99', type: 'Abonnement', categorie: '📱 Téléphone' },
    { from: 'Amazon', subject: 'Confirmation de commande', date: '03/07/2026', montant: '45.00', type: 'Achat', categorie: '🛒 Shopping' },
    { from: 'Canal+', subject: 'Prélèvement abonnement', date: '05/07/2026', montant: '22.99', type: 'Abonnement', categorie: '🎬 Streaming' },
    { from: 'Carrefour', subject: 'Votre ticket de caisse', date: '04/07/2026', montant: '67.30', type: 'Achat', categorie: '🍔 Alimentation' },
    { from: 'H&M', subject: 'Votre commande', date: '06/07/2026', montant: '34.99', type: 'Achat', categorie: '👗 Vêtements' },
    { from: 'Pharmacie', subject: 'Ordonnance juillet', date: '07/07/2026', montant: '12.50', type: 'Achat', categorie: '💊 Santé' },
    { from: 'Loyer', subject: 'Prélèvement loyer juillet', date: '01/07/2026', montant: '550.00', type: 'Facture', categorie: '🏠 Logement' },
    { from: 'Steam', subject: 'Achat jeu vidéo', date: '05/07/2026', montant: '19.99', type: 'Achat', categorie: '🎮 Loisirs' }
  ];

  const total = depensesTest.reduce((sum, d) => sum + parseFloat(d.montant), 0);
  res.json({ depenses: depensesTest, total: total.toFixed(2) });
});

// Route pour générer le compte rendu mensuel avec Mistral
app.get('/compte-rendu', async function(req, res) {
  const depenses = [
    { from: 'Netflix', categorie: '🎬 Streaming', montant: 15.99 },
    { from: 'Spotify', categorie: '🎵 Musique', montant: 9.99 },
    { from: 'EDF', categorie: '💡 Énergie', montant: 87.50 },
    { from: 'Orange', categorie: '📱 Téléphone', montant: 29.99 },
    { from: 'Amazon', categorie: '🛒 Shopping', montant: 45.00 },
    { from: 'Canal+', categorie: '🎬 Streaming', montant: 22.99 },
    { from: 'Carrefour', categorie: '🍔 Alimentation', montant: 67.30 },
    { from: 'H&M', categorie: '👗 Vêtements', montant: 34.99 },
    { from: 'Pharmacie', categorie: '💊 Santé', montant: 12.50 },
    { from: 'Loyer', categorie: '🏠 Logement', montant: 550.00 },
    { from: 'Steam', categorie: '🎮 Loisirs', montant: 19.99 }
  ];

  const resume = depenses.map(d =>
    `${d.from} (${d.categorie}) : ${d.montant}€`
  ).join('\n');

  try {
    const reponse = await mistral.chat.complete({
      model: 'mistral-small-latest',
      messages: [
        {
          role: 'system',
          content: 'Tu es un assistant financier personnel. Tu analyses les dépenses par catégorie et donnes des conseils clairs et bienveillants en français.'
        },
        {
          role: 'user',
          content: `Voici mes dépenses de juillet 2026 :\n${resume}\n\nFais un compte rendu mensuel avec : le total, la répartition par catégorie, et 3 conseils personnalisés.`
        }
      ]
    });

    const texte = reponse.choices[0].message.content;
    res.json({ compteRendu: texte });

  } catch (erreur) {
    console.log('Erreur compte rendu :', erreur.message);
    res.json({ erreur: erreur.message });
  }
});

// Route pour générer le fichier Excel
app.get('/excel/test', async function(req, res) {
  try {
    const ExcelJS = require('exceljs');
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Rapport Juillet 2026');

    sheet.columns = [
      { header: 'Expéditeur', key: 'from', width: 20 },
      { header: 'Sujet', key: 'subject', width: 35 },
      { header: 'Catégorie', key: 'categorie', width: 20 },
      { header: 'Type', key: 'type', width: 15 },
      { header: 'Date', key: 'date', width: 15 },
      { header: 'Montant (€)', key: 'montant', width: 15 }
    ];

    sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    sheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF1a1a2e' }
    };

    const depenses = [
      { from: 'Netflix', subject: 'Votre abonnement mensuel', categorie: '🎬 Streaming', type: 'Abonnement', date: '01/07/2026', montant: 15.99 },
      { from: 'Spotify', subject: 'Reçu de paiement', categorie: '🎵 Musique', type: 'Abonnement', date: '01/07/2026', montant: 9.99 },
      { from: 'EDF', subject: 'Votre facture de juillet', categorie: '💡 Énergie', type: 'Facture', date: '05/07/2026', montant: 87.50 },
      { from: 'Orange', subject: 'Facture téléphone juillet', categorie: '📱 Téléphone', type: 'Abonnement', date: '02/07/2026', montant: 29.99 },
      { from: 'Amazon', subject: 'Confirmation de commande', categorie: '🛒 Shopping', type: 'Achat', date: '03/07/2026', montant: 45.00 },
      { from: 'Canal+', subject: 'Prélèvement abonnement', categorie: '🎬 Streaming', type: 'Abonnement', date: '05/07/2026', montant: 22.99 },
      { from: 'Carrefour', subject: 'Votre ticket de caisse', categorie: '🍔 Alimentation', type: 'Achat', date: '04/07/2026', montant: 67.30 },
      { from: 'H&M', subject: 'Votre commande', categorie: '👗 Vêtements', type: 'Achat', date: '06/07/2026', montant: 34.99 },
      { from: 'Pharmacie', subject: 'Ordonnance juillet', categorie: '💊 Santé', type: 'Achat', date: '07/07/2026', montant: 12.50 },
      { from: 'Loyer', subject: 'Prélèvement loyer juillet', categorie: '🏠 Logement', type: 'Facture', date: '01/07/2026', montant: 550.00 },
      { from: 'Steam', subject: 'Achat jeu vidéo', categorie: '🎮 Loisirs', type: 'Achat', date: '05/07/2026', montant: 19.99 }
    ];

    depenses.forEach(function(d) { sheet.addRow(d); });

    const total = depenses.reduce((s, d) => s + d.montant, 0);
    const totalRow = sheet.addRow({
      from: '', subject: '', categorie: '', type: '',
      date: 'TOTAL', montant: total.toFixed(2)
    });
    totalRow.font = { bold: true };
    totalRow.fill = {
      type: 'pattern', pattern: 'solid',
      fgColor: { argb: 'FFf0f4f8' }
    };

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename=rapport-juillet-2026.xlsx');
    await workbook.xlsx.write(res);
    res.end();

  } catch (erreur) {
    console.log('Erreur Excel :', erreur.message);
    res.json({ erreur: erreur.message });
  }
});

// ---- CHAT ----
app.post('/chat', async function(req, res) {
  const messageUtilisateur = req.body.message;
  try {
    const reponse = await mistral.chat.complete({
      model: 'mistral-small-latest',
      messages: [
        {
          role: 'system',
          content: 'Tu es un assistant personnel intelligent. Tu aides à gérer les emails, le calendrier, les finances et les documents.'
        },
        {
          role: 'user',
          content: messageUtilisateur
        }
      ]
    });
    const texte = reponse.choices[0].message.content;
    res.json({ reponse: texte });
  } catch (erreur) {
    res.json({ erreur: 'Erreur avec Mistral : ' + erreur.message });
  }
});

app.listen(3000, function() {
  console.log('Serveur démarré sur http://localhost:3000');
});