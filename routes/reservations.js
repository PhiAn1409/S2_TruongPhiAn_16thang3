var express = require("express");
var router = express.Router();
let { checkLogin } = require('../utils/authHandler')
let reservationController = require('../controllers/reservations')
let mongoose = require('mongoose')

// GET - get all reservations of current user
router.get('/', checkLogin, async function (req, res, next) {
    try {
        let result = await reservationController.getAllReservations(req.userId);
        res.send({
            status: 200,
            data: result,
            message: "Danh sách đơn đặt hàng"
        });
    } catch (error) {
        res.status(400).send({
            status: 400,
            message: error.message
        });
    }
});

// GET - get a specific reservation by ID
router.get('/:id', checkLogin, async function (req, res, next) {
    try {
        let result = await reservationController.getReservationById(req.params.id);
        if (!result) {
            return res.status(404).send({
                status: 404,
                message: "Đơn đặt hàng không tồn tại"
            });
        }
        res.send({
            status: 200,
            data: result,
            message: "Chi tiết đơn đặt hàng"
        });
    } catch (error) {
        res.status(400).send({
            status: 400,
            message: error.message
        });
    }
});

// POST - reserve a cart
router.post('/reserveACart', checkLogin, async function (req, res, next) {
    let session = await mongoose.startSession();
    session.startTransaction();
    
    try {
        let result = await reservationController.reserveACart(req.userId, session);
        await session.commitTransaction();
        session.endSession();
        
        res.status(201).send({
            status: 201,
            data: result,
            message: "Đặt hàng từ giỏ hàng thành công"
        });
    } catch (error) {
        await session.abortTransaction();
        session.endSession();
        res.status(400).send({
            status: 400,
            message: error.message
        });
    }
});

// POST - reserve items (list of products and quantities)
router.post('/reserveItems', checkLogin, async function (req, res, next) {
    let session = await mongoose.startSession();
    session.startTransaction();
    
    try {
        let { items } = req.body;
        
        if (!items || !Array.isArray(items)) {
            throw new Error('Items phải là một mảng');
        }

        let result = await reservationController.reserveItems(req.userId, items, session);
        await session.commitTransaction();
        session.endSession();
        
        res.status(201).send({
            status: 201,
            data: result,
            message: "Đặt hàng thành công"
        });
    } catch (error) {
        await session.abortTransaction();
        session.endSession();
        res.status(400).send({
            status: 400,
            message: error.message
        });
    }
});

// POST - cancel a reservation (must be in transaction)
router.post('/cancelReserve/:id', checkLogin, async function (req, res, next) {
    let session = await mongoose.startSession();
    session.startTransaction();
    
    try {
        let result = await reservationController.cancelReserve(req.params.id, session);
        await session.commitTransaction();
        session.endSession();
        
        res.send({
            status: 200,
            data: result,
            message: "Hủy đơn đặt hàng thành công"
        });
    } catch (error) {
        await session.abortTransaction();
        session.endSession();
        res.status(400).send({
            status: 400,
            message: error.message
        });
    }
});

module.exports = router;
