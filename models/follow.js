module.exports = (sequelize, DataTypes) => {
  const Follow = sequelize.define('Follow', {
    followerId: { type: DataTypes.INTEGER, primaryKey: true },
    followingId: { type: DataTypes.INTEGER, primaryKey: true }
  }, { updatedAt: false });

  Follow.associate = ({ User }) => {
    Follow.belongsTo(User, { as: 'account', foreignKey: 'followingId' });
  };

  return Follow;
};
