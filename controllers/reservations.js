let reservationModel = require('../schemas/reservations');
let cartModel = require('../schemas/carts');
let inventoryModel = require('../schemas/inventories');
let productModel = require('../schemas/products');

module.exports = {
    // Get all reservations of a user
    getAllReservations: async function (userId) {
        try {
            let reservations = await reservationModel.find({
                user: userId
            })
                .populate({
                    path: 'user',
                    select: 'username email fullName'
                })
                .populate({
                    path: 'items.product',
                    select: 'title price slug'
                });
            return reservations;
        } catch (error) {
            throw error;
        }
    },

    // Get a specific reservation by ID
    getReservationById: async function (reservationId) {
        try {
            let reservation = await reservationModel.findById(reservationId)
                .populate({
                    path: 'user',
                    select: 'username email fullName'
                })
                .populate({
                    path: 'items.product',
                    select: 'title price slug'
                });
            return reservation;
        } catch (error) {
            throw error;
        }
    },

    // Reserve a cart
    reserveACart: async function (userId, session) {
        try {
            // Get user's cart
            let userCart = await cartModel.findOne({ user: userId });

            if (!userCart || userCart.cartItems.length === 0) {
                throw new Error('Giỏ hàng trống');
            }

            // Prepare reservation items
            let reservationItems = [];
            let totalAmount = 0;

            for (let cartItem of userCart.cartItems) {
                let product = await productModel.findById(cartItem.product).session(session);
                let inventory = await inventoryModel.findOne({
                    product: cartItem.product
                }).session(session);

                if (!inventory || inventory.stock < cartItem.quantity) {
                    throw new Error(`Sản phẩm ${product.title} không đủ số lượng`);
                }

                let subtotal = product.price * cartItem.quantity;
                reservationItems.push({
                    product: cartItem.product,
                    quantity: cartItem.quantity,
                    title: product.title,
                    price: product.price,
                    subtotal: subtotal
                });

                totalAmount += subtotal;

                // Update inventory - reduce stock and increase reserved
                await inventoryModel.updateOne(
                    { product: cartItem.product },
                    {
                        $inc: {
                            stock: -cartItem.quantity,
                            reserved: cartItem.quantity
                        }
                    },
                    { session }
                );
            }

            // Create reservation
            let expiredDate = new Date();
            expiredDate.setDate(expiredDate.getDate() + 7); // 7 days reservation

            let newReservation = new reservationModel({
                user: userId,
                items: reservationItems,
                amount: totalAmount,
                expiredIn: expiredDate,
                status: 'actived'
            });

            await newReservation.save({ session });

            // Clear cart
            await cartModel.updateOne(
                { user: userId },
                { cartItems: [] },
                { session }
            );

            return await this.getReservationById(newReservation._id);
        } catch (error) {
            throw error;
        }
    },

    // Reserve items (list of products and quantities)
    reserveItems: async function (userId, items, session) {
        try {
            // items should be array like: [{product: id, quantity: num}, ...]
            if (!Array.isArray(items) || items.length === 0) {
                throw new Error('Danh sách sản phẩm không hợp lệ');
            }

            let reservationItems = [];
            let totalAmount = 0;

            for (let item of items) {
                let product = await productModel.findById(item.product).session(session);
                if (!product) {
                    throw new Error(`Sản phẩm với ID ${item.product} không tồn tại`);
                }

                let inventory = await inventoryModel.findOne({
                    product: item.product
                }).session(session);

                if (!inventory || inventory.stock < item.quantity) {
                    throw new Error(`Sản phẩm ${product.title} không đủ số lượng`);
                }

                let subtotal = product.price * item.quantity;
                reservationItems.push({
                    product: item.product,
                    quantity: item.quantity,
                    title: product.title,
                    price: product.price,
                    subtotal: subtotal
                });

                totalAmount += subtotal;

                // Update inventory - reduce stock and increase reserved
                await inventoryModel.updateOne(
                    { product: item.product },
                    {
                        $inc: {
                            stock: -item.quantity,
                            reserved: item.quantity
                        }
                    },
                    { session }
                );
            }

            // Create reservation
            let expiredDate = new Date();
            expiredDate.setDate(expiredDate.getDate() + 7); // 7 days reservation

            let newReservation = new reservationModel({
                user: userId,
                items: reservationItems,
                amount: totalAmount,
                expiredIn: expiredDate,
                status: 'actived'
            });

            await newReservation.save({ session });

            return await this.getReservationById(newReservation._id);
        } catch (error) {
            throw error;
        }
    },

    // Cancel a reservation
    cancelReserve: async function (reservationId, session) {
        try {
            let reservation = await reservationModel.findById(reservationId).session(session);

            if (!reservation) {
                throw new Error('Đơn đặt hàng không tồn tại');
            }

            if (reservation.status === 'cancelled') {
                throw new Error('Đơn đặt hàng đã hủy trước đó');
            }

            // Restore inventory
            for (let item of reservation.items) {
                await inventoryModel.updateOne(
                    { product: item.product },
                    {
                        $inc: {
                            stock: item.quantity,
                            reserved: -item.quantity
                        }
                    },
                    { session }
                );
            }

            // Update reservation status
            reservation.status = 'cancelled';
            await reservation.save({ session });

            return reservation;
        } catch (error) {
            throw error;
        }
    }
};
