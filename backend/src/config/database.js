const mongoose=require("mongoose");

const connectDB = async ()=>{
    await mongoose.connect(process.env.MONGO_URI);
    try {
        await mongoose.connection.collection("users").dropIndex("emailId_1");
        console.log("Dropped stale emailId_1 index");
    } catch (err) {
        // Ignore if index does not exist
    }
}

module.exports={connectDB};
