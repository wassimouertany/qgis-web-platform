require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const multer = require('multer');
const path = require('path');
const fs = require('fs').promises;
const extractZip = require('extract-zip');
const { v4: uuidv4 } = require('uuid');

const Map = require('./models/Map');
const User = require('./models/User');
const { auth, isAdmin } = require('./middleware/auth');
const authRoutes = require('./routes/auth');

const app = express();
const PORT = process.env.PORT || 5000;

// CORS
app.use(cors());
app.use(express.json());

// Dossier statique pour les cartes
app.use('/maps', express.static(path.join(__dirname, 'public', 'maps')));

// Configuration Multer pour les fichiers .zip
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, path.join(__dirname, 'uploads'));
  },
  filename: (req, file, cb) => {
    cb(null, `${Date.now()}-${file.originalname}`);
  },
});

const upload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ext !== '.zip') {
      return cb(new Error('Seuls les fichiers .zip sont autorisés'), false);
    }
    cb(null, true);
  },
});

// Connexion MongoDB
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/qgis-web-app';

mongoose
  .connect(MONGODB_URI)
  .then(async () => {
    console.log('MongoDB connecté');

    // Créer l'admin par défaut s'il n'y a aucun utilisateur
    const userCount = await User.countDocuments();
    if (userCount === 0) {
      const admin = new User({
        username: 'admin',
        password: 'adminpassword',
        role: 'admin',
      });
      await admin.save();
      console.log('Compte admin créé (username: admin, password: adminpassword)');
    }
  })
  .catch((err) => console.error('Erreur connexion MongoDB:', err));

// Créer les dossiers nécessaires au démarrage
Promise.all([
  fs.mkdir(path.join(__dirname, 'uploads'), { recursive: true }),
  fs.mkdir(path.join(__dirname, 'public', 'maps'), { recursive: true }),
]).catch((err) => console.error('Erreur création dossiers:', err));

// Routes d'authentification
app.use('/api/auth', authRoutes);

// Route de test
app.get('/', (req, res) => {
  res.json({ message: 'API QGIS Web App' });
});

// GET /api/maps - Liste des cartes (auth requis)
app.get('/api/maps', auth, async (req, res) => {
  try {
    const maps = await Map.find().sort({ createdAt: -1 });
    res.json(maps);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Erreur lors de la récupération des cartes' });
  }
});

// POST /api/maps/upload - Upload d'un fichier ZIP (auth + isAdmin)
app.post('/api/maps/upload', auth, isAdmin, upload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'Aucun fichier fourni' });
  }

  const zipPath = req.file.path;
  const originalName = path.basename(req.file.originalname, '.zip');
  const uniqueId = uuidv4();
  const extractPath = path.join(__dirname, 'public', 'maps', uniqueId);

  try {
    await fs.mkdir(extractPath, { recursive: true });
    await extractZip(zipPath, { dir: extractPath });
    await fs.unlink(zipPath);

    const map = new Map({
      title: originalName,
      url: `/maps/${uniqueId}/index.html`,
    });
    await map.save();

    res.status(201).json(map);
  } catch (err) {
    console.error(err);
    try {
      await fs.unlink(zipPath).catch(() => {});
      await fs.rm(extractPath, { recursive: true }).catch(() => {});
    } catch (cleanupErr) {
      console.error('Erreur nettoyage:', cleanupErr);
    }
    res.status(500).json({ error: 'Erreur lors du traitement du fichier ZIP' });
  }
});

// DELETE /api/maps/:id - Suppression d'une carte (auth + isAdmin)
app.delete('/api/maps/:id', auth, isAdmin, async (req, res) => {
  try {
    const map = await Map.findById(req.params.id);
    if (!map) {
      return res.status(404).json({ error: 'Carte non trouvée' });
    }

    // Extraire l'ID du dossier depuis l'URL (/maps/UNIQUE_ID/index.html)
    const pathParts = map.url.split('/');
    const folderId = pathParts[2];
    const folderPath = path.join(__dirname, 'public', 'maps', folderId);

    await Map.findByIdAndDelete(req.params.id);

    try {
      await fs.rm(folderPath, { recursive: true });
    } catch (fsErr) {
      console.warn('Dossier non trouvé ou déjà supprimé:', folderPath);
    }

    res.json({ message: 'Carte supprimée' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Erreur lors de la suppression' });
  }
});

app.listen(PORT, () => {
  console.log(`Serveur démarré sur le port ${PORT}`);
});
