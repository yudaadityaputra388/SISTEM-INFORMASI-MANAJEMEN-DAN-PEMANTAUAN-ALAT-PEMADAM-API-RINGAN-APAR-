const jwt = require('jsonwebtoken');

// Kunci rahasia untuk enkripsi token
const SECRET_KEY = process.env.JWT_SECRET || 'rahasia_k3_apar_2026';

// Middleware 1: Memeriksa apakah user sudah login (memiliki token)
const verifyToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // Format: "Bearer <TOKEN>"

  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Akses ditolak: Token tidak ditemukan. Silakan login terlebih dahulu.'
    });
  }

  try {
    const decoded = jwt.verify(token, SECRET_KEY);
    req.user = decoded; // Menyimpan data user (id, nama, role)
    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: 'Token tidak valid atau telah kadaluarsa.'
    });
  }
};

// Middleware 2: Memeriksa apakah role user diizinkan mengakses endpoint
const checkRole = (allowedRoles) => {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Akses ditolak: Fitur ini khusus untuk role [${allowedRoles.join(', ')}].`
      });
    }
    next();
  };
};

module.exports = { verifyToken, checkRole };