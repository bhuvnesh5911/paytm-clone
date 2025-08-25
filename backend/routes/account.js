// backend/routes/account.js
const express = require('express');
const { authMiddleware } = require('../middleware');
const { Account } = require('../db');
const mongoose = require('mongoose');

const router = express.Router();

router.get("/balance", authMiddleware, async (req, res) => {
    try {
        const account = await Account.findOne({ userId: req.userId });

        if (!account) {
            return res.status(404).json({ message: "Account not found" });
        }

        res.json({ balance: account.balance });
    } catch (error) {
        console.error("Error fetching balance:", error);
        res.status(500).json({ message: "Internal server error" });
    }
});

router.post("/transfer", authMiddleware, async (req, res) => {
    const session = await mongoose.startSession();

    try {
        session.startTransaction();
        const { amount, to } = req.body;

        if (!amount || amount <= 0) {
            throw new Error("Invalid transfer amount");
        }

        // Fetch the accounts inside the session
        const account = await Account.findOne({ userId: req.userId }).session(session);
        if (!account) {
            throw new Error("Sender account not found");
        }

        if (account.balance < amount) {
            throw new Error("Insufficient balance");
        }

        const toAccount = await Account.findOne({ userId: to }).session(session);
        if (!toAccount) {
            throw new Error("Recipient account not found");
        }

        // Perform the transfer
        await Account.updateOne(
            { userId: req.userId },
            { $inc: { balance: -amount } }
        ).session(session);

        await Account.updateOne(
            { userId: to },
            { $inc: { balance: amount } }
        ).session(session);

        // Commit the transaction
        await session.commitTransaction();

        res.json({ message: "Transfer successful" });
    } catch (error) {
        console.error("Error during transfer:", error);

        // Abort transaction if something goes wrong
        await session.abortTransaction();

        res.status(400).json({
            message: error.message || "Transfer failed"
        });
    } finally {
        session.endSession(); // always close the session
    }
});

module.exports = router;
