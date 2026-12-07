import mongoose from "mongoose";

const connectDb = async () => {
    try {
        console.log("MongoDB URI exists:", !!process.env.MONGODB_URI);

        await mongoose.connect(process.env.MONGODB_URI);

        console.log("DB connected");
    } catch (error) {
        console.log("DB connection failed:", error.message);
        throw error;
    }
};

export default connectDb;