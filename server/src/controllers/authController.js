const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");

// Generate JWT token
const generateToken = (userId) => {
  return jwt.sign({ id: userId }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || "7d",
  });
};

// Register a new fan
const signup = async (req, res) => {
  try {
    const { name, email, password } = req.body || {};

    // Check required fields
    if (typeof name!=="string" || !name.trim() || name.length>60 || typeof email!=="string" || !/^\S+@\S+\.\S+$/.test(email.trim()) || typeof password!=="string" || Buffer.byteLength(password)>72) {
      return res.status(400).json({
        message: "Enter a name (up to 60 characters), valid email and password (up to 72 bytes)",
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        message: "Password must be at least 8 characters long",
      });
    }

    // Check if user already exists
    const existingUser = await User.findOne({
      email: email.trim().toLowerCase(),
    });

    if (existingUser) {
      return res.status(409).json({
        message: "Email is already registered",
      });
    }

    // Hash password before saving
    const hashedPassword = await bcrypt.hash(password, 12);

    // Public signup always creates a fan
    const user = await User.create({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      password: hashedPassword,
      role: "fan",
    });

    const token = generateToken(user._id);

    return res.status(201).json({
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        message: "Email is already registered",
      });
    }

    console.error("Signup error:", error.name);

    return res.status(500).json({
      message: "Server error during signup",
    });
  }
};

const login = async (req, res) => {
  try {
    const { email, password } = req.body || {};

    // Check required fields
    if (typeof email!=="string" || !email.trim() || typeof password!=="string" || !password) {
      return res.status(400).json({
        message: "Email and password are required",
      });
    }

    // Find user and explicitly include hidden password
    const user = await User.findOne({
      email: email.trim().toLowerCase(),
    }).select("+password");

    // Check if user exists
    if (!user) {
      return res.status(401).json({
        message: "Invalid email or password",
      });
    }

    // Compare entered password with hashed password
    const isPasswordCorrect = await bcrypt.compare(password, user.password);

    if (!isPasswordCorrect) {
      return res.status(401).json({
        message: "Invalid email or password",
      });
    }

    // Generate JWT
    const token = generateToken(user._id);

    return res.status(200).json({
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    console.error("Login error:", error.name);

    return res.status(500).json({
      message: "Server error during login",
    });
  }
};

module.exports = { signup, login };
