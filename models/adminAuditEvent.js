module.exports = (sequelize, DataTypes) => sequelize.define('AdminAuditEvent', {
  actorId: DataTypes.INTEGER,
  actorUsername: DataTypes.STRING(24),
  targetId: DataTypes.INTEGER,
  targetUsername: DataTypes.STRING(24),
  action: DataTypes.STRING(16),
  roleFrom: DataTypes.STRING(16),
  roleTo: DataTypes.STRING(16),
  reason: DataTypes.STRING(200)
}, { updatedAt: false });
