module.exports = (sequelize, DataTypes) => sequelize.define('DirectChat', {
  lowUserId: DataTypes.INTEGER,
  highUserId: DataTypes.INTEGER,
  lowReadId: { type: DataTypes.INTEGER, defaultValue: 0 },
  highReadId: { type: DataTypes.INTEGER, defaultValue: 0 },
  lastMessageId: DataTypes.INTEGER
}, { timestamps: false });
