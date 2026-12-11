module.exports = (sequelize, DataTypes) => sequelize.define('DirectMessage', {
  chatId: DataTypes.INTEGER,
  senderId: DataTypes.INTEGER,
  clientId: DataTypes.UUID,
  text: DataTypes.TEXT
}, { updatedAt: false });
