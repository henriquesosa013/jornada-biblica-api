import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
    name: { type: String, required: true},
    email: {type: String, required: true, unique: true},
    password: {type: String, required: true},
    score: {type: Number, default: 0},
    isadm:{type: Boolean, default: false},
    avisosVistosEm: {type: Date, default: null},
    suspensa: {type: Boolean, default: false},
    senhaMudouEm: {type: Date, default: null},
    createdAt: {type: Date, default: Date.now}
});

export default mongoose.model('User', userSchema);