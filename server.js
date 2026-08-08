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
// Fonction réutilisable pour récupérer les dépenses depuis Gmail
async function recupererDepenses() {
  const gmail = google.gmail({ version: 'v1', auth: oauth2Client });
  const liste = await gmail.users.messages.list({
    userId: 'me',
    maxResults: 50
  });

  const motsCles = ['facture', 'invoice', 'abonnement', 'paiement', 'reçu', 'receipt', 'subscription', 'prélèvement', 'order', 'commande', 'confirmation', 'achat'];

  const categories = {
    'netflix': '🎬 Streaming',
    'spotify': '🎵 Musique',
    'canal': '🎬 Streaming',
    'edf': '💡 Énergie',
    'engie': '💡 Énergie',
    'orange': '📱 Téléphone',
    'sfr': '📱 Téléphone',
    'free': '📱 Téléphone',
    'amazon': '🛒 Shopping',
    'cdiscount': '🛒 Shopping',
    'carrefour': '🍔 Alimentation',
    'leclerc': '🍔 Alimentation',
    'h&m': '👗 Vêtements',
    'zara': '👗 Vêtements',
    'pharmacie': '💊 Santé',
    'loyer': '🏠 Logement',
    'steam': '🎮 Loisirs',
    'playstation': '🎮 Loisirs'
  };

  const resultats = [];

  await Promise.all(
    liste.data.messages.map(async function(msg) {
      const detail = await gmail.users.messages.get({
        userId: 'me',
        id: msg.id,
        format: 'metadata',
        metadataHeaders: ['From', 'Subject', 'Date']
      });

      const headers = detail.data.payload.headers;
      const subject = headers.find(h => h.name === 'Subject')?.value || '';
      const from = headers.find(h => h.name === 'From')?.value || '';
      const date = headers.find(h => h.name === 'Date')?.value || '';

      const estFinancier = motsCles.some(mot =>
        subject.toLowerCase().includes(mot) ||
        from.toLowerCase().includes(mot)
      );

      if (estFinancier) {
        const montantMatch = subject.match(/(\d+[.,]\d{2})\s*€|€\s*(\d+[.,]\d{2})/);
        const montant = montantMatch ? montantMatch[1] || montantMatch[2] : '0.00';

        const fromLower = from.toLowerCase();
        let categorie = '🛒 Shopping';
        for (const [mot, cat] of Object.entries(categories)) {
          if (fromLower.includes(mot)) {
            categorie = cat;
            break;
          }
        }

        resultats.push({ from, subject, date, montant, type: 'Dépense', categorie });
      }
    })
  );

  return resultats;
}

// Route finances avec vrais mails Gmail
app.get('/finances/test', async function(req, res) {
  try {
    const depenses = await recupererDepenses();
    const total = depenses.reduce((sum, d) => sum + parseFloat(d.montant), 0);
    res.json({ depenses, total: total.toFixed(2) });
  } catch (erreur) {
    console.log('Erreur finances :', erreur.message);
    res.json({ erreur: erreur.message });
  }
});

// Route pour générer le compte rendu mensuel avec Mistral
app.get('/compte-rendu', async function(req, res) {
  try {
    const depenses = await recupererDepenses();
    const resume = depenses.map(d =>
      `${d.from} (${d.categorie}) : ${d.montant}€`
    ).join('\n');

    const reponse = await mistral.chat.complete({
      model: 'mistral-small-latest',
      messages: [
        {
          role: 'system',
          content: 'Tu es un assistant financier personnel. Tu analyses les dépenses par catégorie et donnes des conseils clairs et bienveillants en français.'
        },
        {
          role: 'user',
          content: `Voici mes dépenses récentes :\n${resume}\n\nFais un compte rendu mensuel avec : le total, la répartition par catégorie, et 3 conseils personnalisés.`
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
    const depenses = await recupererDepenses();

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Rapport Finances');

    sheet.columns = [
      { header: 'Expéditeur', key: 'from', width: 30 },
      { header: 'Sujet', key: 'subject', width: 40 },
      { header: 'Catégorie', key: 'categorie', width: 20 },
      { header: 'Type', key: 'type', width: 15 },
      { header: 'Date', key: 'date', width: 20 },
      { header: 'Montant (€)', key: 'montant', width: 15 }
    ];

    sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    sheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF1a1a2e' }
    };

    depenses.forEach(function(d) { sheet.addRow(d); });

    const total = depenses.reduce((s, d) => s + parseFloat(d.montant), 0);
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
    res.setHeader('Content-Disposition', 'attachment; filename=rapport-finances.xlsx');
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