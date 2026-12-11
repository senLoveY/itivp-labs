module.exports = (sequelize, DataTypes) => sequelize.define('DirectMessage', {
  chatId: DataTypes.INTEGER,
  senderId: DataTypes.INTEGER,
  clientId: DataTypes.UUID,
  text: DataTypes.TEXT,
  replyToId: DataTypes.INTEGER,
  image: DataTypes.JSONB,
  reactions: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} }
}, { updatedAt: false });
