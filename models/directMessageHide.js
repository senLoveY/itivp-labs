module.exports = (sequelize, DataTypes) => sequelize.define('DirectMessageHide', {
  userId: { type: DataTypes.INTEGER, primaryKey: true },
  messageId: { type: DataTypes.INTEGER, primaryKey: true }
}, { timestamps: false });
