module.exports = (sequelize, DataTypes) => sequelize.define('MessageBlock', {
  blockerId: { type: DataTypes.INTEGER, primaryKey: true },
  blockedId: { type: DataTypes.INTEGER, primaryKey: true }
}, { timestamps: false });
