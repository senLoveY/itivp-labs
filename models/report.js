module.exports = (sequelize, DataTypes) => {
  const Report = sequelize.define('Report', {
    reporterId: DataTypes.INTEGER,
    moderatorId: DataTypes.INTEGER,
    moderatorUsername: DataTypes.STRING(24),
    resolutionNote: DataTypes.STRING(280),
    targetType: DataTypes.STRING(10),
    targetId: DataTypes.STRING(24),
    tweetId: DataTypes.INTEGER,
    commentId: DataTypes.STRING(24),
    reason: DataTypes.STRING(16),
    excerpt: DataTypes.TEXT,
    status: { type: DataTypes.STRING(12), defaultValue: 'pending' },
    resolvedAt: DataTypes.DATE
  });

  Report.associate = ({ User }) => {
    Report.belongsTo(User, { as: 'reporter', foreignKey: 'reporterId' });
    Report.belongsTo(User, { as: 'moderator', foreignKey: 'moderatorId' });
  };

  return Report;
};
