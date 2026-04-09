const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json({ limit: '50mb' }));

// Stockage en mémoire
let users = {};
let posts = [];
let messages = {};
let otpStore = {};

// Générer OTP
function generateOTP() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

// Simulation d'envoi d'email
async function sendOTPEmail(email, otp, type) {
  console.log(`\n📧 ===== CODE OTP ${type.toUpperCase()} =====`);
  console.log(`Email: ${email}`);
  console.log(`Code: ${otp}`);
  console.log(`Valable 5 minutes`);
  console.log(`=====================================\n`);
  return true;
}

// ===== ROUTES AUTH AVEC OTP =====

app.post('/api/auth/register/send-otp', async (req, res) => {
  const { username, email, password } = req.body;
  
  if (!username || !email || !password) {
    return res.status(400).json({ message: 'Tous les champs sont requis' });
  }
  
  if (password.length < 4) {
    return res.status(400).json({ message: 'Mot de passe min 4 caractères' });
  }
  
  if (users[email]) {
    return res.status(400).json({ message: 'Email déjà utilisé' });
  }
  
  const otp = generateOTP();
  otpStore[email] = {
    otp,
    expires: Date.now() + 5 * 60 * 1000,
    data: { username, email, password, avatar: username.substring(0,2).toUpperCase() }
  };
  
  await sendOTPEmail(email, otp, 'inscription');
  res.json({ message: 'Code OTP envoyé', email });
});

app.post('/api/auth/register/verify', (req, res) => {
  const { email, otp } = req.body;
  
  const stored = otpStore[email];
  if (!stored) {
    return res.status(400).json({ message: 'Aucun code actif' });
  }
  
  if (Date.now() > stored.expires) {
    delete otpStore[email];
    return res.status(400).json({ message: 'Code expiré' });
  }
  
  if (stored.otp !== otp) {
    return res.status(400).json({ message: 'Code incorrect' });
  }
  
  const { username, password, avatar } = stored.data;
  const user = {
    id: Date.now().toString(),
    username,
    email,
    password,
    avatar,
    profileImage: '',
    bio: '',
    friends: [],
    friendRequests: [],
    createdAt: new Date()
  };
  
  users[email] = user;
  delete otpStore[email];
  
  console.log(`✅ Nouvel utilisateur inscrit: ${username}`);
  res.json({ message: 'Inscription réussie', user: { id: user.id, username, email, avatar } });
});

app.post('/api/auth/login/send-otp', async (req, res) => {
  const { email, password } = req.body;
  
  const user = users[email];
  if (!user || user.password !== password) {
    return res.status(400).json({ message: 'Email ou mot de passe incorrect' });
  }
  
  const otp = generateOTP();
  otpStore[email] = {
    otp,
    expires: Date.now() + 5 * 60 * 1000,
    data: { email }
  };
  
  await sendOTPEmail(email, otp, 'connexion');
  res.json({ message: 'Code OTP envoyé', email });
});

app.post('/api/auth/login/verify', (req, res) => {
  const { email, otp } = req.body;
  
  const stored = otpStore[email];
  if (!stored) {
    return res.status(400).json({ message: 'Aucun code actif' });
  }
  
  if (Date.now() > stored.expires) {
    delete otpStore[email];
    return res.status(400).json({ message: 'Code expiré' });
  }
  
  if (stored.otp !== otp) {
    return res.status(400).json({ message: 'Code incorrect' });
  }
  
  const user = users[email];
  delete otpStore[email];
  
  res.json({
    token: user.id,
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
      avatar: user.avatar,
      profileImage: user.profileImage,
      bio: user.bio,
      friends: user.friends,
      friendRequests: user.friendRequests
    }
  });
});

// ===== AUTRES ROUTES =====

app.get('/api/users', (req, res) => {
  const allUsers = Object.values(users).map(u => ({
    id: u.id,
    username: u.username,
    email: u.email,
    avatar: u.avatar,
    profileImage: u.profileImage,
    bio: u.bio,
    friends: u.friends
  }));
  res.json(allUsers);
});

app.get('/api/users/:id', (req, res) => {
  const user = Object.values(users).find(u => u.id === req.params.id);
  if (!user) return res.status(404).json({ message: 'Utilisateur non trouvé' });
  res.json({
    id: user.id,
    username: user.username,
    email: user.email,
    avatar: user.avatar,
    profileImage: user.profileImage,
    bio: user.bio,
    friends: user.friends,
    friendRequests: user.friendRequests
  });
});

app.put('/api/users/:id', (req, res) => {
  const user = Object.values(users).find(u => u.id === req.params.id);
  if (!user) return res.status(404).json({ message: 'Utilisateur non trouvé' });
  
  if (req.body.bio !== undefined) user.bio = req.body.bio;
  if (req.body.profileImage !== undefined) user.profileImage = req.body.profileImage;
  if (req.body.avatar !== undefined) user.avatar = req.body.avatar;
  
  res.json({ message: 'Profil mis à jour', user });
});

app.post('/api/posts', (req, res) => {
  const { authorId, content, mediaUrl, mediaType } = req.body;
  const author = Object.values(users).find(u => u.id === authorId);
  if (!author) return res.status(404).json({ message: 'Auteur non trouvé' });
  
  const post = {
    id: Date.now().toString(),
    authorId,
    authorName: author.username,
    authorAvatar: author.avatar,
    authorProfileImage: author.profileImage,
    content: content || '',
    mediaUrl: mediaUrl || '',
    mediaType: mediaType || '',
    date: new Date(),
    likes: [],
    likedBy: [],
    comments: []
  };
  posts.unshift(post);
  res.json(post);
});

app.get('/api/posts/feed/:userId', (req, res) => {
  const userId = req.params.userId;
  const user = Object.values(users).find(u => u.id === userId);
  if (!user) return res.status(404).json({ message: 'Utilisateur non trouvé' });
  
  const friendIds = user.friends || [];
  const feedPosts = posts.filter(p => 
    p.authorId === userId || friendIds.includes(p.authorId)
  );
  res.json(feedPosts);
});

app.put('/api/posts/:postId/like', (req, res) => {
  const { userId } = req.body;
  const post = posts.find(p => p.id === req.params.postId);
  if (!post) return res.status(404).json({ message: 'Post non trouvé' });
  
  const index = post.likes.indexOf(userId);
  if (index === -1) {
    post.likes.push(userId);
    post.likedBy.push(userId);
  } else {
    post.likes.splice(index, 1);
    post.likedBy = post.likedBy.filter(id => id !== userId);
  }
  res.json({ likes: post.likes.length, liked: index === -1 });
});

app.post('/api/posts/:postId/comment', (req, res) => {
  const { userId, text } = req.body;
  const post = posts.find(p => p.id === req.params.postId);
  const user = Object.values(users).find(u => u.id === userId);
  if (!post || !user) return res.status(404).json({ message: 'Non trouvé' });
  
  post.comments.push({
    id: Date.now().toString(),
    authorId: userId,
    authorName: user.username,
    text,
    date: new Date()
  });
  res.json(post.comments);
});

app.post('/api/friends/request', (req, res) => {
  const { fromId, toId } = req.body;
  const toUser = Object.values(users).find(u => u.id === toId);
  if (!toUser) return res.status(404).json({ message: 'Utilisateur non trouvé' });
  if (!toUser.friendRequests) toUser.friendRequests = [];
  if (!toUser.friendRequests.includes(fromId)) {
    toUser.friendRequests.push(fromId);
  }
  res.json({ message: 'Demande envoyée' });
});

app.post('/api/friends/accept', (req, res) => {
  const { userId, friendId } = req.body;
  const user = Object.values(users).find(u => u.id === userId);
  const friend = Object.values(users).find(u => u.id === friendId);
  if (!user || !friend) return res.status(404).json({ message: 'Non trouvé' });
  
  if (!user.friends) user.friends = [];
  if (!friend.friends) friend.friends = [];
  
  if (!user.friends.includes(friendId)) user.friends.push(friendId);
  if (!friend.friends.includes(userId)) friend.friends.push(userId);
  user.friendRequests = (user.friendRequests || []).filter(id => id !== friendId);
  
  res.json({ message: 'Demande acceptée' });
});

app.post('/api/friends/reject', (req, res) => {
  const { userId, friendId } = req.body;
  const user = Object.values(users).find(u => u.id === userId);
  if (user) {
    user.friendRequests = (user.friendRequests || []).filter(id => id !== friendId);
  }
  res.json({ message: 'Demande refusée' });
});

app.get('/api/messages/:userId/:friendId', (req, res) => {
  const key = [req.params.userId, req.params.friendId].sort().join('_');
  res.json(messages[key] || []);
});

app.post('/api/messages', (req, res) => {
  const { fromId, toId, text } = req.body;
  const key = [fromId, toId].sort().join('_');
  if (!messages[key]) messages[key] = [];
  const msg = { id: Date.now().toString(), fromId, toId, text, date: new Date(), read: false };
  messages[key].push(msg);
  res.json(msg);
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', message: 'Facemok server running!', usersCount: Object.keys(users).length, postsCount: posts.length });
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'facemok.html'));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`\n🚀 Facemok server démarré sur http://localhost:${PORT}`);
  console.log(`📝 API: http://localhost:${PORT}/api/health\n`);
});