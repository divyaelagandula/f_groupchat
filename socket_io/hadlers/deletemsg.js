const { now } = require("sequelize/lib/utils");
const group=require('../../models/group')
module.exports =  (io, socket) => {
socket.on('message-deleted', async ({ messageId,timestamp, currentRoomName }) => {
        console.log(`Received from user: ${socket.user.name}, Room: ${currentRoomName}, messageId: ${messageId}`);
        socket.broadcast.to(currentRoomName).emit('message-deleted', {
           messageId:messageId,
           currentRoomName:currentRoomName,
            userId: socket.user.id,
            timestamp:timestamp
         
        });
    }); 
};