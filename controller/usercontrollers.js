const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const axios = require('axios'); // Add axios to the requires
const User = require('../models/User');
const dotenv = require("dotenv");
dotenv.config();

// User Registration
exports.registerUser = async (req, res) => {
    const { username, email, password } = req.body;
    if (!username || !email || !password) {
        return res.status(400).json({ error: 'All fields are required' });
    }

    try {
        const existingUser = await User.findOne({ email });
        if (existingUser) {
            return res.status(400).json({ error: 'Email already in use' });
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        const newUser = new User({ username, email, password: hashedPassword });
        await newUser.save();
        res.status(201).json({ message: 'User registered successfully' });
    } catch (error) {
        res.status(500).json({ error: 'Error registering user' });
    }
};

// User Login
exports.loginUser = async (req, res) => {
    const { username, password } = req.body;
    if (!username || !password) {
        return res.status(400).json({ error: 'Username and password are required' });
    }

    try {
        const user = await User.findOne({ username });
        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: '3m' });

        // Exclude password and other sensitive fields before returning user
        const { password: _, resetToken, resetTokenExpiry, ...userData } = user.toObject();

        res.status(200).json({
            token,
            user: userData
        });
    } catch (error) {
        res.status(500).json({ error: 'Error logging in user' });
    }
};


// Store Instagram username for a user
exports.storeInstaUsername = async (req, res) => {
    const { insta_username } = req.body;
    const userId = req.user.id; // Get ID from authenticated user

    if (!insta_username) {
        return res.status(400).json({ error: "Instagram username is required" });
    }

    try {
        const existingUser = await User.findById(userId);
        if (!existingUser) {
            return res.status(404).json({ error: "User not found" });
        }

        existingUser.insta_username = insta_username;
        await existingUser.save();

        res.status(200).json({ 
            message: "Instagram username stored successfully",
            user: {
                id: existingUser._id,
                insta_username: existingUser.insta_username
            }
        });
    } catch (error) {
        console.error("Error storing insta username:", error);
        if (error.name === 'CastError') {
            return res.status(400).json({ error: "Invalid user ID format" });
        }
        res.status(500).json({ error: "Error in storing Instagram username" });
    }
};



// Post Instagram Comment
exports.postComment = async (req, res) => {
    const { mediaId, commentText } = req.body;
    const userId = req.user.id;

    if (!mediaId || !commentText) {
        return res.status(400).json({ error: 'Media ID and comment text are required' });
    }

    if (commentText.length > 300) {
        return res.status(400).json({ error: 'Comment cannot be longer than 300 characters' });
    }

    try {
        // Get the user to verify they have an Instagram username
        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        if (!user.insta_username) {
            return res.status(400).json({ error: 'Instagram username not set for this user' });
        }

        // Instagram Graph API endpoint for posting comments
        // Note: This requires the 'instagram_manage_comments' permission
        const url = `https://graph.instagram.com/${mediaId}/comments`;
        
        const response = await axios.post(url, null, {
            params: {
                message: commentText,
                access_token: "IGAARyPjOfdWNBZAE1qQVZAzWTk1UWFPUkV4MlVkZAWwzcXduZAE81MldaNm9MOU5nQ0hKRFpHUXRvZA1UwN09PVkxJYUV2TEhsdUlXSnRKcnhadHpUenFhYnlhUDJtUmFzV1U5Y3k5YmQ4YS1RTVVEc1B0cHk4cXlNanpOelQxZAkwzQQZDZD"
            }
        });

        // If we reach here, the comment was posted successfully
        res.status(200).json({
            success: true,
            message: 'Comment posted successfully',
            comment: {
                id: response.data.id,
                text: commentText,
                username: user.insta_username,
                timestamp: new Date().toISOString()
            }
        });

    } catch (error) {
        console.error('Error posting comment:', error.response?.data || error.message);
        
        let errorMessage = 'Error posting comment';
        if (error.response?.data?.error) {
            errorMessage = error.response.data.error.message || errorMessage;
        }
        
        res.status(500).json({
            success: false,
            error: errorMessage
        });
    }
};
