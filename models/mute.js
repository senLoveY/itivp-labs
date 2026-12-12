module.exports = (sequelize, DataTypes) => {
  const Mute = sequelize.define('Mute', {
    userId: { type: DataTypes.INTEGER, primaryKey: true },
    mutedUserId: { type: DataTypes.INTEGER, primaryKey: true }
  }, { updatedAt: false });

  Mute.associate = ({ User }) => {
    Mute.belongsTo(User, { as: 'account', foreignKey: 'mutedUserId' });
  };

  return Mute;
};
